#!/usr/bin/env python3
"""Low-latency mode for Samsung TVs with a built-in browser (2011-2015 Smart TVs).

The Mac screen is encoded as JPEG frames; a tiny page opened in the TV's
browser (via Samsung's MainTVAgent2 RunBrowser) fetches the newest frame as
soon as the previous one has been drawn. No audio, lower frame rate, but well
under a second of delay instead of the ~3 s a DLNA player buffers.

  python3 fastview.py --tv 10.0.0.74 [--fps 15] [--quality 4] [--fit fill|fit]
"""
import argparse, os, signal, http.server, re, socket, socketserver, subprocess, sys, threading, time, urllib.request

PORT = 8792
LATEST = {"jpg": b"", "seq": 0, "t": 0.0}
COND = threading.Condition()
STATS = {"served": 0, "since": time.time()}
PROC = {"p": None}

PAGE = b"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>Mac</title>
<style>html,body{margin:0;background:#000;overflow:hidden;width:100%;height:100%}
img{position:absolute;left:0;top:0;width:100%;height:100%}</style></head><body>
<img id="a"><img id="b" style="visibility:hidden">
<script>
var a=document.getElementById('a'),b=document.getElementById('b'),seq=0;
function next(){
  var img=b; img.onload=function(){img.style.visibility='visible';a.style.visibility='hidden';
    var t=a;a=b;b=t;setTimeout(next,0);};
  img.onerror=function(){setTimeout(next,500);};
  img.src='/frame.jpg?after='+seq+'&r='+Math.random(); seq++;
}
next();
</script></body></html>"""


def capture(screen, fps, quality, fit, height=1080):
    w, h = height * 16 // 9, height
    crop = {
        "fill": f"crop='min(iw,ih*16/9)':'min(ih,iw*9/16)',scale={w}:{h}:flags=lanczos",
        "fit": f"scale={w}:{h}:force_original_aspect_ratio=decrease:flags=lanczos,"
               f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2",
        "stretch": f"scale={w}:{h}:flags=lanczos,setsar=1",
    }[fit]
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-fflags", "nobuffer",
           "-f", "avfoundation", "-pixel_format", "nv12", "-capture_cursor", "1",
           "-framerate", str(fps), "-i", f"{screen}:none",
           "-vf", crop + ",format=yuvj420p", "-c:v", "mjpeg", "-q:v", str(quality),
           "-f", "image2pipe", "pipe:1"]
    while True:
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
        PROC["p"] = p
        buf = b""
        while True:
            chunk = p.stdout.read1(1 << 20)
            if not chunk:
                break
            buf += chunk
            while True:
                s = buf.find(b"\xff\xd8")
                e = buf.find(b"\xff\xd9", s + 2)
                if s < 0 or e < 0:
                    break
                with COND:
                    LATEST.update(jpg=buf[s:e + 2], seq=LATEST["seq"] + 1, t=time.time())
                    COND.notify_all()
                buf = buf[e + 2:]
        time.sleep(1)


class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith("/frame.jpg"):
            m = re.search(r"after=(\d+)", self.path)
            with COND:      # long-poll: wait for a frame newer than the last one shown
                start = LATEST["seq"]
                COND.wait_for(lambda: LATEST["seq"] != start or not m, timeout=1.0)
                jpg = LATEST["jpg"]
            STATS["served"] += 1
            body, ctype = jpg, "image/jpeg"
        else:
            body, ctype = PAGE, "text/html; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def tv_soap(tv, action, args=""):
    st = "urn:samsung.com:service:MainTVAgent2:1"
    env = (f'<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" '
           f's:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:{action} xmlns:u="{st}">{args}'
           f'</u:{action}></s:Body></s:Envelope>')
    req = urllib.request.Request(f"http://{tv}:7676/smp_50_", data=env.encode(), headers={
        "Content-Type": 'text/xml; charset="utf-8"', "SOAPAction": f'"{st}#{action}"'})
    return urllib.request.urlopen(req, timeout=10).read().decode(errors="replace")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tv", required=True)
    ap.add_argument("--fps", type=int, default=15)
    ap.add_argument("--quality", type=int, default=4, help="JPEG q, 2 (best) .. 10")
    ap.add_argument("--fit", default="fill", choices=["fill", "fit", "stretch"])
    ap.add_argument("--screen", default=None)
    ap.add_argument("--height", type=int, default=1080, help="1080 or 720")
    a = ap.parse_args()
    out = subprocess.run(["ffmpeg", "-f", "avfoundation", "-list_devices", "true", "-i", ""],
                         capture_output=True, text=True).stderr
    m = re.search(r"\[(\d+)\]\s+Capture screen 0", out)
    screen = a.screen or (m.group(1) if m else "1")
    def bye(*_):
        if PROC["p"]:
            PROC["p"].kill()    # avfoundation does not always exit on a closed pipe
        if "--keep-browser" not in sys.argv:
            try:
                tv_soap(a.tv, "StopBrowser")
            except Exception:
                pass
        os._exit(0)
    signal.signal(signal.SIGTERM, bye)
    signal.signal(signal.SIGINT, bye)
    threading.Thread(target=capture, args=(screen, a.fps, a.quality, a.fit, a.height), daemon=True).start()
    srv = Server(("0.0.0.0", PORT), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect((a.tv, 9)); ip = s.getsockname()[0]
    url = f"http://{ip}:{PORT}/"
    print("Seite:", url, flush=True)
    reply = tv_soap(a.tv, "RunBrowser", f"<BrowserURL>{url}</BrowserURL>")
    ok = "<Result>OK</Result>" in reply
    print("Browser geöffnet" if ok else f"RunBrowser abgelehnt: {reply[-200:]}", flush=True)
    while True:
        time.sleep(5)
        dt = time.time() - STATS["since"]
        kb = len(LATEST["jpg"]) // 1024
        print(f"TV holt {STATS['served'] / dt:.1f} Bilder/s, {kb} KiB/Bild", flush=True)
        STATS.update(served=0, since=time.time())


if __name__ == "__main__":
    main()
