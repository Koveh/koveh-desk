#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MirrorCast CLI — free Mac screen mirroring to DLNA smart TVs.
DLNA) TVs that support neither AirPlay, Chromecast nor Miracast-from-macOS.

Pipeline:
  screen (AVFoundation) -> ffmpeg live encoder -> ring buffer ->
  built-in HTTP server (disguises the live stream as a huge, finite file) ->
  UPnP/DLNA AVTransport push to the TV.

Hard-earned compatibility tricks baked in (see README):
  * MPEG-PS ("DVD style") with MPEG-2 + AC3 — the codec path these TVs
    actually decode via DLNA, regardless of what GetProtocolInfo claims.
  * The fake file size MUST stay below 2^31 bytes — many TV firmwares do
    signed 32-bit math on Content-Length and reject anything larger.
  * Small bounded Range probes (e.g. "last 368 bytes") must be answered
    with exactly that many bytes, or the TV declares the file unsupported.
  * Every new connection gets a multi-MB burst from the ring buffer so the
    TV's probing phase is fed instantly.

Usage:
  python3 mirror.py                     # discover TV, start mirroring
  python3 mirror.py --tv 192.168.1.50   # skip discovery, use this IP
  python3 mirror.py --profile mkv       # try another format profile
  python3 mirror.py --audio auto|none|N # sound: BlackHole autodetect / off / device index
  python3 mirror.py list                # list all DLNA renderers in the network
  python3 mirror.py stop | status       # control the remembered TV
Stop mirroring with Ctrl+C.

Requires: macOS, Python 3.9+, ffmpeg (brew install ffmpeg).
Optional sound: BlackHole 2ch (brew install blackhole-2ch).
"""

import argparse
import http.server
import json
import os
import re
import shutil
import signal
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from collections import deque

BASE = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.environ.get("MIRRORCAST_CONFIG") or os.path.join(BASE, "config.json")
STREAM_PORT = 8790

# Many TV firmwares compute file sizes in signed 32-bit integers.
# Anything >= 2^31 overflows and gets rejected as "file not supported".
FAKE_SIZE = 1_900_000_000
FAKE_DURATION = "0:36:00.000"   # coherent with ~7 Mbit/s; watchdog re-pushes after

CHUNK = 65536
RING_BYTES = 48 * 1024 * 1024   # history kept so a reconnecting TV can resume
BURST_CHUNKS = 64               # fallback head start for containers we cannot index
# Open-ended requests this close to the end of the fake file are the TV looking
# for the last timestamp (to compute the duration), not playback.
TAIL_ZONE = 64 * 1024 * 1024
TAIL_BYTES = 1024 * 1024        # what we answer such a probe with
# Loopback devices that carry the Mac's system sound, in order of preference.
LOOPBACK_NAMES = ("Speaker Audio Recorder", "BlackHole")

PROFILES = {
    # Proven on Philips xxPFSxxxx (2016, non-Android). Start here.
    "ps":        {"mime": "video/mpeg", "pn": "DLNA.ORG_PN=MPEG_PS_PAL;", "ext": "mpg",
                  "v": ["-vf", "scale=720:576,setdar=16/9,format=yuv420p", "-r", "25",
                        "-c:v", "mpeg2video", "-b:v", "4500k", "-minrate", "4500k",
                        "-maxrate", "4500k", "-bufsize", "1600k", "-g", "15"],
                  "a": ["-c:a", "ac3", "-b:a", "192k", "-ar", "48000", "-ac", "2"],
                  "mux": ["-max_interleave_delta", "500000", "-flush_packets", "1",
                          "-muxrate", "8000000", "-f", "vob"]},
    "ps-mp2":    {"mime": "video/mpeg", "pn": "DLNA.ORG_PN=MPEG_PS_PAL;", "ext": "mpg",
                  "v": ["-vf", "scale=720:576,setdar=16/9,format=yuv420p", "-r", "25",
                        "-c:v", "mpeg2video", "-b:v", "4500k", "-minrate", "4500k",
                        "-maxrate", "4500k", "-bufsize", "1600k", "-g", "15"],
                  "a": ["-c:a", "mp2", "-b:a", "192k", "-ar", "48000", "-ac", "2"],
                  "mux": ["-max_interleave_delta", "500000", "-flush_packets", "1",
                          "-muxrate", "8000000", "-f", "vob"]},
    "m2ts":      {"mime": "video/vnd.dlna.mpeg-tts", "pn": "DLNA.ORG_PN=MPEG_TS_SD_EU_T;", "ext": "m2ts",
                  "v": ["-vf", "scale=720:576,setdar=16/9,format=yuv420p", "-r", "25",
                        "-c:v", "mpeg2video", "-b:v", "4500k", "-maxrate", "5M",
                        "-bufsize", "1800k", "-g", "15"],
                  "a": ["-c:a", "ac3", "-b:a", "192k", "-ar", "48000", "-ac", "2"],
                  "mux": ["-mpegts_m2ts_mode", "1", "-f", "mpegts"]},
    "mkv":       {"mime": "video/x-matroska", "pn": "", "ext": "mkv",
                  "v": ["-vf", "scale=-2:720,format=yuv420p", "-r", "25",
                        "-c:v", "libx264", "-profile:v", "high", "-level", "4.0",
                        "-preset", "ultrafast", "-tune", "zerolatency",
                        "-b:v", "3500k", "-maxrate", "4M", "-bufsize", "6M", "-g", "50"],
                  "a": ["-c:a", "ac3", "-b:a", "192k", "-ar", "48000", "-ac", "2"],
                  "mux": ["-f", "matroska"]},
    "m2ts-h264": {"mime": "video/vnd.dlna.mpeg-tts", "pn": "", "ext": "m2ts",
                  "v": ["-vf", "scale=-2:720,format=yuv420p", "-r", "25",
                        "-c:v", "libx264", "-profile:v", "high", "-level", "4.0",
                        "-preset", "ultrafast", "-tune", "zerolatency",
                        "-b:v", "3500k", "-maxrate", "4M", "-bufsize", "6M", "-g", "50"],
                  "a": ["-c:a", "ac3", "-b:a", "192k", "-ar", "48000", "-ac", "2"],
                  "mux": ["-mpegts_m2ts_mode", "1", "-f", "mpegts"]},
    # UE55F7000 panel is 1920x1080. The 16:10 Mac screen is cropped to 16:9
    # (FIT_FILTERS["fill"]); at 1920x1200 that is 1:1 pixels with no scaling blur.
    # zerolatency drops x264's lookahead and frame threads (about 1 s of delay).
    # AC3 is the audio these DVB-era Samsungs decode most reliably over DLNA.
    "1080":      {"mime": "video/vnd.dlna.mpeg-tts",
                  "pn": "DLNA.ORG_PN=AVC_TS_MP_HD_AC3;", "ext": "m2ts",
                  "v": ["-vf", "{fit},format=yuv420p",
                        "-r", "25",
                        "-c:v", "libx264", "-profile:v", "high", "-level", "4.1",
                        "-preset", "veryfast", "-tune", "zerolatency", "-bf", "0",
                        "-b:v", "16M", "-maxrate", "18M", "-bufsize", "6M", "-g", "15"],
                  "a": ["-af", "aresample=async=1", "-c:a", "ac3", "-b:a", "192k",
                        "-ar", "48000", "-ac", "2"],
                  "mux": ["-muxdelay", "0", "-muxpreload", "0",
                          "-mpegts_m2ts_mode", "1", "-f", "mpegts"]},
}


# ----------------------------------------------------------------------------
# Config
# ----------------------------------------------------------------------------

def load_config():
    try:
        with open(CONFIG_PATH) as f:
            return json.load(f)
    except Exception:
        return {}


def save_config(cfg):
    try:
        with open(CONFIG_PATH, "w") as f:
            json.dump(cfg, f, indent=2)
    except Exception:
        pass


# ----------------------------------------------------------------------------
# Discovery — any DLNA MediaRenderer in the local network
# ----------------------------------------------------------------------------

def ssdp_search(timeout=3.0):
    """Returns {uuid: (ip, location)} for all MediaRenderers that answer."""
    msg = ('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\n'
           'MAN: "ssdp:discover"\r\nMX: 2\r\n'
           'ST: urn:schemas-upnp-org:device:MediaRenderer:1\r\n\r\n').encode()
    found = {}
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.settimeout(timeout)
    try:
        s.sendto(msg, ("239.255.255.250", 1900))
        while True:
            data, addr = s.recvfrom(4096)
            loc = re.search(rb"(?im)^LOCATION:\s*(\S+)", data)
            uid = re.search(rb"uuid:([0-9a-fA-F-]+)", data)
            if loc and uid:
                found[uid.group(1).decode().lower()] = (addr[0], loc.group(1).decode())
    except socket.timeout:
        pass
    finally:
        s.close()
    return found


def describe(location):
    """Fetches a device description; returns (friendly_name, control_url, service_type)."""
    xml_data = urllib.request.urlopen(location, timeout=6).read()
    root = ET.fromstring(xml_data)
    ns = {"d": "urn:schemas-upnp-org:device-1-0"}
    base = re.match(r"(https?://[^/]+)", location).group(1)
    name = root.findtext(".//d:friendlyName", "?", ns)
    for svc in root.iter("{urn:schemas-upnp-org:device-1-0}service"):
        stype = svc.findtext("d:serviceType", "", ns)
        if "AVTransport" in stype:
            ctrl = svc.findtext("d:controlURL", "", ns)
            if not ctrl.startswith("http"):
                ctrl = base + (ctrl if ctrl.startswith("/") else "/" + ctrl)
            return name, ctrl, stype
    return name, None, None


def pick_renderer(args, cfg):
    """Chooses the target TV: --tv IP > remembered uuid > single renderer."""
    for attempt in range(60):
        devices = ssdp_search()
        if args.tv:
            for uid, (ip, loc) in devices.items():
                if ip == args.tv:
                    return uid, ip, loc
        elif cfg.get("uuid") in devices:
            uid = cfg["uuid"]
            return uid, devices[uid][0], devices[uid][1]
        elif len(devices) == 1:
            uid = next(iter(devices))
            return uid, devices[uid][0], devices[uid][1]
        elif len(devices) > 1 and attempt == 0:
            print("Mehrere DLNA-Geräte gefunden — bitte eins per --tv <IP> wählen:")
            for uid, (ip, loc) in devices.items():
                try:
                    name, _, _ = describe(loc)
                except Exception:
                    name = "?"
                print(f"  {ip}  {name}")
            if not args.wait:
                sys.exit(1)
        print("Suche Fernseher ... (einschalten & gleiches WLAN?)", flush=True)
        time.sleep(4)
    sys.exit("Kein DLNA-Renderer gefunden.")


def local_ip(peer):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.connect((peer, 9))
    ip = s.getsockname()[0]
    s.close()
    return ip


# ----------------------------------------------------------------------------
# SOAP / AVTransport
# ----------------------------------------------------------------------------

def soap(ctrl, stype, action, extra=""):
    env = f'''<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
<s:Body><u:{action} xmlns:u="{stype}"><InstanceID>0</InstanceID>{extra}</u:{action}></s:Body></s:Envelope>'''
    req = urllib.request.Request(ctrl, data=env.encode(), headers={
        "Content-Type": 'text/xml; charset="utf-8"',
        "SOAPAction": f'"{stype}#{action}"'})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.read().decode(errors="replace")
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        m = re.search(r"<errorCode>(\d+)</errorCode>", body)
        raise RuntimeError(f"UPnP {action}: HTTP {e.code}"
                           + (f" Code {m.group(1)}" if m else "")) from None


def esc(s):
    return (s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
             .replace('"', "&quot;"))


def tv_play(ctrl, stype, url, mime, flags):
    SESSION["base"] = None   # new push = fresh byte mapping for the TV
    SESSION["pushed"] = time.time()
    SERVED["bytes"] = 0
    didl = (f'<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" '
            f'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">'
            f'<item id="0" parentID="-1" restricted="1"><dc:title>Mac Bildschirm</dc:title>'
            f'<upnp:class>object.item.videoItem</upnp:class>'
            f'<res protocolInfo="http-get:*:{mime}:{flags}" size="{FAKE_SIZE}" '
            f'duration="{FAKE_DURATION}">{url}</res></item></DIDL-Lite>')
    try:
        soap(ctrl, stype, "Stop")
        time.sleep(1)
    except Exception:
        pass
    soap(ctrl, stype, "SetAVTransportURI",
         f"<CurrentURI>{esc(url)}</CurrentURI><CurrentURIMetaData>{esc(didl)}</CurrentURIMetaData>")
    soap(ctrl, stype, "Play", "<Speed>1</Speed>")


def tv_state(ctrl, stype):
    m = re.search(r"<CurrentTransportState>([^<]*)", soap(ctrl, stype, "GetTransportInfo"))
    return m.group(1) if m else "?"


# ----------------------------------------------------------------------------
# Capture + ring buffer
# ----------------------------------------------------------------------------

def list_avf_devices():
    try:
        return subprocess.run(["ffmpeg", "-f", "avfoundation", "-list_devices", "true", "-i", ""],
                              capture_output=True, text=True, timeout=15).stderr
    except Exception:
        return ""


def detect_screen_index():
    m = re.search(r"\[(\d+)\]\s+Capture screen 0", list_avf_devices())
    return m.group(1) if m else "0"


def detect_audio_index():
    """Returns (avfoundation index, device name) of a loopback device, or (None, None)."""
    out = list_avf_devices()
    audio = out.split("audio devices:")[-1] if "audio devices:" in out else ""
    for name in LOOPBACK_NAMES:
        m = re.search(rf"\[(\d+)\]\s+([^\n]*{re.escape(name)}[^\n]*)", audio)
        if m:
            return m.group(1), m.group(2).strip()
    return None, None


def _switch_audio(*args):
    tool = shutil.which("SwitchAudioSource")
    if not tool:
        return None
    try:
        return subprocess.run([tool, *args], capture_output=True, text=True,
                              timeout=5).stdout.strip()
    except Exception:
        return None


def route_output_to(device):
    """Points the Mac's sound output at the loopback device, so the TV hears it.

    A loopback input only carries what macOS plays into it: with the output
    left on the MacBook speakers the stream's audio track is pure silence.
    Returns the previous output so it can be restored on exit."""
    current = _switch_audio("-c", "-t", "output")
    if current is None:
        print("Hinweis: SwitchAudioSource fehlt (brew install switchaudio-osx) — "
              f"Tonausgabe bitte selbst auf „{device}“ stellen.", flush=True)
        return None
    if current == device:
        return None
    _switch_audio("-t", "output", "-s", device)
    print(f"Tonausgabe: {current} → {device} (wird beim Beenden zurückgestellt)", flush=True)
    return current


def packet_size(profile):
    """TS packet size for keyframe indexing, or None for PS/MKV."""
    mux = PROFILES[profile]["mux"]
    if "mpegts" not in mux:
        return None
    return 192 if "-mpegts_m2ts_mode" in mux else 188


def is_video_keyframe(ts):
    """True for the TS packet that starts a video key frame (PES 0xE0-0xEF, RAI set)."""
    if len(ts) < 188 or ts[0] != 0x47 or not ts[1] & 0x40:   # need payload_unit_start
        return False
    afc = (ts[3] >> 4) & 3
    if afc not in (2, 3) or ts[4] == 0 or not ts[5] & 0x40:  # random_access_indicator
        return False
    if afc == 2:
        return False
    p = 5 + ts[4]
    return ts[p:p + 3] == b"\x00\x00\x01" and 0xE0 <= ts[p + 3] <= 0xEF


# How a 16:10 Mac screen goes onto a 16:9 TV.
FIT_FILTERS = {
    # crop top and bottom: fills the TV, sharpest (1:1 at 1920x1200)
    "fill": "crop='min(iw,ih*16/9)':'min(ih,iw*9/16)',scale=1920:1080:flags=lanczos",
    # whole screen with black side bars
    "fit": "scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,"
           "pad=1920:1080:(ow-iw)/2:(oh-ih)/2",
    # whole screen, slightly squashed
    "stretch": "scale=1920:1080:flags=lanczos,setsar=1",
}
FIT = {"mode": "fill"}


def ffmpeg_cmd(profile, screen_idx, audio_idx):
    p = PROFILES[profile]
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "warning",
           "-fflags", "nobuffer", "-thread_queue_size", "512",
           # nv12 is already 4:2:0: no colour conversion before the encoder
           "-f", "avfoundation", "-pixel_format", "nv12",
           "-capture_cursor", "1", "-framerate", "25",
           "-i", f"{screen_idx}:{audio_idx if audio_idx is not None else 'none'}"]
    cmd += [a.replace("{fit}", FIT_FILTERS[FIT["mode"]]) for a in p["v"]]
    cmd += (p["a"] if audio_idx is not None else ["-an"])
    cmd += p["mux"] + ["pipe:1"]
    return cmd


class StreamHub:
    """One persistent encoder feeding a byte-addressed ring buffer.

    Reconnecting clients resume at the exact byte offset they request —
    duplicated content makes picky TV players fast-forward and glitch.
    Requests for not-yet-produced bytes block until the encoder catches up;
    only unknown/stale positions fall back to the burst."""

    def __init__(self, profile, screen_idx, audio_idx):
        self.cfg = (profile, screen_idx, audio_idx)
        self.ring = deque()          # list of (absolute_byte_offset, chunk)
        self.ring_bytes = 0
        self.total = 0               # total bytes produced so far
        self.cond = threading.Condition()
        self.psize = packet_size(profile)
        self.keyframes = deque(maxlen=4096)   # absolute offsets of video key frames
        self._scan = b""             # unscanned bytes, starting at a packet boundary
        self._scan_off = 0           # absolute offset of self._scan[0]
        threading.Thread(target=self._pump, daemon=True).start()

    def _index(self, chunk):
        """Records where key frames start, so a new viewer can join right there."""
        ps = self.psize
        buf = self._scan + chunk
        n = len(buf) // ps * ps
        for i in range(0, n, ps):
            if is_video_keyframe(buf[i + ps - 188:i + ps]):
                self.keyframes.append(self._scan_off + i)
        self._scan = buf[n:]
        self._scan_off += n

    def _pump(self):
        while True:
            proc = subprocess.Popen(ffmpeg_cmd(*self.cfg),
                                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
            self.proc = proc
            print("  [ffmpeg] Encoder gestartet", flush=True)
            # A restarted encoder begins a new stream: realign the packet scanner.
            self._scan, self._scan_off = b"", self.total
            while True:
                # read1 hands over whatever ffmpeg has flushed, instead of
                # waiting for a full 64 KiB.
                chunk = proc.stdout.read1(CHUNK)
                if not chunk:
                    break
                with self.cond:
                    if self.psize:
                        self._index(chunk)
                    self.ring.append((self.total, chunk))
                    self.total += len(chunk)
                    self.ring_bytes += len(chunk)
                    while self.ring_bytes > RING_BYTES:
                        self.ring_bytes -= len(self.ring.popleft()[1])
                    self.cond.notify_all()
            print("  [ffmpeg] Encoder endete — Neustart in 2s "
                  "(Bildschirmaufnahme-Berechtigung erteilt?)", flush=True)
            time.sleep(2)

    def tail_aligned(self, n):
        """The newest ~n bytes, cut to whole TS packets when we can."""
        with self.cond:
            end = self._scan_off if self.psize else self.total   # end of last full packet
            extra = self.total - end
            parts, got = [], 0
            for _, c in reversed(self.ring):
                parts.append(c)
                got += len(c)
                if got >= n + extra:
                    break
        data = b"".join(reversed(parts))
        data = data[:len(data) - extra]
        k = min(n, len(data))
        if self.psize:
            k -= k % self.psize
        return data[len(data) - k:] if k else b""

    def reader(self, want_byte=None, on_base=None):
        with self.cond:
            oldest = self.ring[0][0] if self.ring else self.total
            if want_byte is None:
                # Join at the newest key frame: the TV gets a decodable picture
                # at once and plays from (almost) live instead of a fixed
                # multi-second cushion.
                keys = [k for k in self.keyframes if k >= oldest]
                if keys:
                    pos = keys[-1]
                else:
                    pos = max(oldest, self.total - BURST_CHUNKS * CHUNK)
                if on_base:
                    on_base(pos)
            elif want_byte < oldest:
                pos = oldest
            else:
                pos = want_byte   # Zukunft: Leseschleife wartet auf Produktion
        while True:
            with self.cond:
                while self.total <= pos:
                    self.cond.wait(timeout=10)
                oldest = self.ring[0][0] if self.ring else self.total
                if pos < oldest:
                    pos = oldest
                out = []
                for off, c in self.ring:
                    if off + len(c) > pos:
                        out.append(c[pos - off:] if off < pos else c)
                pos = self.total
            for c in out:
                yield c


HUB = None
SERVED = {"bytes": 0}        # bytes sent to the TV since the last push (diagnostics)
ACTIVE = {"mime": "video/mpeg", "flags": ""}
SESSION = {"base": None, "pushed": 0.0}   # hub byte that corresponds to the TV's file offset 0


class StreamHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        rng = self.headers.get("Range", "-") if hasattr(self, "headers") else "-"
        print(f"  [http] {time.strftime('%H:%M:%S')} {self.address_string()} "
              f"{fmt % args} Range: {rng} | live {HUB.total if HUB else 0}", flush=True)

    def _parse_range(self):
        rng = self.headers.get("Range")
        if not rng:
            return 0, None
        m = re.match(r"bytes=(\d+)-(\d*)", rng)
        if not m:
            return 0, None
        return int(m.group(1)), (int(m.group(2)) if m.group(2) else None)

    def _headers(self, start, end):
        if self.headers.get("Range"):
            eff_end = end if end is not None else FAKE_SIZE - 1
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {start}-{eff_end}/{FAKE_SIZE}")
            self.send_header("Content-Length", str(eff_end - start + 1))
        else:
            self.send_response(200)
            self.send_header("Content-Length", str(FAKE_SIZE))
        self.send_header("Content-Type", ACTIVE["mime"])
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("transferMode.dlna.org", "Streaming")
        self.send_header("contentFeatures.dlna.org",
                         f"http-get:*:{ACTIVE['mime']}:{ACTIVE['flags']}")
        self.end_headers()

    def do_HEAD(self):
        start, end = self._parse_range()
        self._headers(start, end)

    def do_GET(self):
        start, end = self._parse_range()
        self._headers(start, end)
        if end is not None and (end - start + 1) <= 4 * 1024 * 1024:
            # Bounded probe (e.g. tail check): answer with exactly n bytes.
            n = end - start + 1
            with HUB.cond:
                data = b"".join(c for _, c in HUB.ring)
            if len(data) >= n:
                payload = data[-n:]
            else:
                pad = b"\x00\x00\x01\xbe" + (n - len(data)).to_bytes(2, "big")
                payload = (pad + b"\xff" * max(0, n - len(data) - 6) + data)[:n]
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass
            return
        if end is None and start >= FAKE_SIZE - TAIL_ZONE:
            # The TV seeks to the "end of the file" for the last timestamp.
            # Waiting for those bytes to exist stalls it ~5 s per attempt and
            # it then plays everything late, so answer at once with fresh data.
            try:
                self.wfile.write(HUB.tail_aligned(TAIL_BYTES))
            except (BrokenPipeError, ConnectionResetError):
                pass
            return
        want = None
        # While the TV is still probing after a push it asks for offset 0
        # several times: join each at the newest key frame instead of
        # replaying what was live when the session began. Later on, offset 0
        # keeps its exact mapping like every other reconnect.
        rejoin = start == 0 and time.time() - SESSION["pushed"] < 20
        if SESSION["base"] is not None and not rejoin:
            want = SESSION["base"] + start
        try:
            for chunk in HUB.reader(want_byte=want,
                                    on_base=lambda p: SESSION.__setitem__("base", p - start)):
                self.wfile.write(chunk)
                SERVED["bytes"] += len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            print("  [http] Client getrennt", flush=True)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


# ----------------------------------------------------------------------------
# Main
# ----------------------------------------------------------------------------

def main():
    cfg = load_config()
    ap = argparse.ArgumentParser(description="Mac -> DLNA-TV Bildschirmspiegelung")
    ap.add_argument("command", nargs="?", default="mirror",
                    choices=["mirror", "stop", "status", "list"])
    ap.add_argument("--tv", default=None, help="IP des Fernsehers (sonst: automatische Suche)")
    ap.add_argument("--profile", default=cfg.get("profile", "ps"), choices=list(PROFILES))
    ap.add_argument("--audio", default="auto", help="'auto' (BlackHole), 'none' oder Geräteindex")
    ap.add_argument("--port", type=int, default=STREAM_PORT)
    ap.add_argument("--screen", default=None, help="AVFoundation-Index des Bildschirms")
    ap.add_argument("--fit", default=cfg.get("fit", "fill"), choices=list(FIT_FILTERS),
                    help="fill = Vollbild (oben/unten beschnitten), fit = schwarze Ränder, "
                         "stretch = gestreckt")
    ap.add_argument("--no-wait", dest="wait", action="store_false",
                    help="nicht auf den TV warten")
    args = ap.parse_args()

    if args.command == "list":
        devices = ssdp_search()
        if not devices:
            print("Keine DLNA-Renderer gefunden.")
        for uid, (ip, loc) in devices.items():
            try:
                name, _, _ = describe(loc)
            except Exception:
                name = "?"
            print(f"{ip}  {name}  uuid:{uid}")
        return

    if not shutil.which("ffmpeg") and args.command == "mirror":
        sys.exit("ffmpeg fehlt: brew install ffmpeg")

    uid, tv_ip, location = pick_renderer(args, cfg)
    name, ctrl, stype = describe(location)
    if not ctrl:
        sys.exit(f"{name} bietet keinen AVTransport-Dienst an.")
    print(f"Gefunden: {name} @ {tv_ip}", flush=True)
    cfg.update(uuid=uid, profile=args.profile, fit=args.fit)
    save_config(cfg)

    if args.command == "status":
        print("Status:", tv_state(ctrl, stype))
        return
    if args.command == "stop":
        soap(ctrl, stype, "Stop")
        print("Gestoppt.")
        return

    FIT["mode"] = args.fit
    prof = PROFILES[args.profile]
    ACTIVE["mime"] = prof["mime"]
    ACTIVE["flags"] = (prof["pn"] + f"DLNA.ORG_OP={os.environ.get('MC_OP', '01')};DLNA.ORG_CI=0;"
                       f"DLNA.ORG_FLAGS={os.environ.get('MC_FLAGS', '0150')}0000000000000000000000000000")

    screen = args.screen or detect_screen_index()
    restore_output = None
    if args.audio == "auto":
        audio, audio_name = detect_audio_index()
        if audio is None:
            print("Kein Loopback-Audiogerät -> Stream ohne Ton.", flush=True)
            print("Ton nachrüsten: brew install blackhole-2ch (siehe README)", flush=True)
        else:
            restore_output = route_output_to(audio_name)
    elif args.audio == "none":
        audio = None
    else:
        audio = args.audio

    my_ip = local_ip(tv_ip)
    print(f"Profil: {args.profile} | Bildschirm: {screen} | Audio: {audio or 'aus'}", flush=True)

    def early_exit(*_):
        # Stopped before playback began: still restore the sound output and
        # kill the capture, which would otherwise block the next start.
        if restore_output:
            _switch_audio("-t", "output", "-s", restore_output)
        if getattr(HUB, "proc", None):
            HUB.proc.kill()
        os._exit(0)
    signal.signal(signal.SIGINT, early_exit)
    signal.signal(signal.SIGTERM, early_exit)

    global HUB
    HUB = StreamHub(args.profile, screen, audio)
    # Wait only until the encoder has produced a key frame (or, for PS/MKV,
    # the small fallback head start) — not for a multi-second cushion.
    target = BURST_CHUNKS * CHUNK
    print("Warte auf den Encoder ...", flush=True)
    for _ in range(120):
        time.sleep(0.5)
        if (HUB.keyframes if HUB.psize else HUB.total >= target):
            break
    print(f"Encoder läuft ({HUB.total // 1024} KiB)", flush=True)

    srv = ThreadingHTTPServer(("0.0.0.0", args.port), StreamHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://{my_ip}:{args.port}/screen.{prof['ext']}"
    print(f"Stream-URL: {url}", flush=True)
    tv_play(ctrl, stype, url, ACTIVE["mime"], ACTIVE["flags"])
    pushed = time.time()
    for _ in range(80):        # how much the TV buffers before it starts
        try:
            if tv_state(ctrl, stype) == "PLAYING":
                print(f"TV spielt nach {time.time() - pushed:.1f} s "
                      f"({SERVED['bytes'] / 1e6:.1f} MB geladen)", flush=True)
                break
        except Exception:
            pass
        time.sleep(0.25)
    print("\nSpiegelung läuft — beenden mit Strg+C.\n", flush=True)

    def cleanup(*_):
        print("\nBeende ...", flush=True)
        if restore_output:
            _switch_audio("-t", "output", "-s", restore_output)
            print(f"Tonausgabe zurück auf {restore_output}", flush=True)
        try:
            soap(ctrl, stype, "Stop")
        except Exception:
            pass
        # avfoundation captures do not always exit on a closed pipe, and a
        # stale capture blocks the next one: kill the encoder outright.
        if getattr(HUB, "proc", None):
            HUB.proc.kill()
        srv.shutdown()
        os._exit(0)

    signal.signal(signal.SIGINT, cleanup)
    signal.signal(signal.SIGTERM, cleanup)

    fails = 0
    while True:
        time.sleep(5)
        try:
            st = tv_state(ctrl, stype)
            if st == "STOPPED":
                fails += 1
                if fails > 8:
                    print("  [tv] TV verweigert dauerhaft — anderes --profile testen "
                          "oder testmatrix.py laufen lassen.", flush=True)
                    cleanup()
                print("  [tv] Neustart der Wiedergabe ...", flush=True)
                tv_play(ctrl, stype, url, ACTIVE["mime"], ACTIVE["flags"])
            elif st == "PLAYING":
                fails = 0
        except Exception as e:
            print(f"  [tv] {type(e).__name__}: {e}", flush=True)


if __name__ == "__main__":
    main()
