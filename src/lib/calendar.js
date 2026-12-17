const { execFile: execFileCb } = require("child_process");
const fs = require("fs");
const path = require("path");
const native = require("./native");
const { promisify } = require("util");

const execFile = promisify(execFileCb);

// Monday 00:00 local, so the week matches a European calendar.
function weekStart(input) {
  const d = input ? new Date(input) : new Date();
  if (Number.isNaN(d.getTime())) return weekStart(new Date());
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function colorOf(value) {
  const raw = String(value || "").trim();
  if (/^#[0-9a-fA-F]{8}$/.test(raw)) return raw.slice(0, 7);
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return "#8e8e93";
}

function isGoogle(title, store) {
  const text = `${title || ""} ${store || ""}`;
  return /gmail|google/i.test(text);
}

// The default calendar and Google ones; other subscriptions (holidays, birthdays) stay out.
function shape(raw, monday) {
  const calendars = new Map();
  for (const c of raw.calendars) {
    const google = isGoogle(c.title, c.store);
    const main = Boolean(raw.main) && c.id === raw.main;
    if (main || google) calendars.set(c.id, { id: c.id, title: c.title, google, main, color: colorOf(c.color) });
  }
  const events = raw.events.filter((e) => calendars.has(e.calendar) && e.start * 1000 >= monday.getTime()).map((e) => {
    const cal = calendars.get(e.calendar);
    return {
      id: `${cal.id}:${e.start}:${e.title}`,
      title: e.title || "Busy",
      start: new Date(e.start * 1000).toISOString(),
      end: new Date(e.end * 1000).toISOString(),
      allDay: e.allDay,
      calendar: cal.title,
      google: cal.google,
      main: cal.main,
      color: cal.color,
    };
  });
  const list = [...calendars.values()];
  return { ok: true, granted: true, google: list.some((c) => c.google), calendars: list, events };
}

class CalendarFeed {
  constructor(userData) {
    this.cache = null;
    this.userData = userData;
  }

  // Precompiled in a release; from source it is built once on first use.
  async binary() {
    const pre = native.prebuilt("calendar-helper");
    if (pre) return pre;
    const src = path.join(__dirname, "..", "calendar", "helper.swift");
    const bin = path.join(this.userData, "bin", "calendar-helper");
    if (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs) {
      fs.mkdirSync(path.dirname(bin), { recursive: true });
      await execFile("/usr/bin/swiftc", ["-O", src, "-o", bin], { timeout: 180000 });
    }
    return bin;
  }

  async helper(args, timeout) {
    const { stdout } = await execFile(await this.binary(), args, { encoding: "utf8", maxBuffer: 16e6, timeout });
    return stdout.trim();
  }

  access() {
    return this.helper(["status"], 10000).catch(() => "denied");
  }

  // Waits for the macOS dialog, so no short timeout.
  ask() {
    this.forget();
    return this.helper(["ask"], 10 * 60 * 1000).catch(() => "denied");
  }

  async week(start) {
    const monday = weekStart(start);
    const key = dayKey(monday);
    if (this.cache && this.cache.key === key && Date.now() - this.cache.at < 45000) return this.cache.data;
    const data = await this.read(monday);
    if (data.ok) this.cache = { key, at: Date.now(), data };
    return data;
  }

  async read(monday) {
    const end = new Date(monday);
    end.setDate(monday.getDate() + 7);
    const none = { ok: false, granted: false, google: false, calendars: [], events: [] };
    let raw;
    try {
      raw = JSON.parse(await this.helper(["week", String(monday.getTime() / 1000), String(end.getTime() / 1000)], 20000));
    } catch (_error) {
      return { ...none, error: "Calendar could not be read." };
    }
    if (raw.status !== "granted") return none; // the page shows the Allow button
    return shape(raw, monday);
  }

  forget() {
    this.cache = null;
  }

  connectGoogle() {
    this.forget();
    return execFile("/usr/bin/open", ["x-apple.systempreferences:com.apple.Internet-Accounts-Settings.extension"]).then(
      () => true,
      () => false
    );
  }
}

function demo() {
  const monday = weekStart("2026-11-26T15:00:00");
  if (dayKey(monday) !== "2026-11-23") throw new Error(dayKey(monday));
  const sunday = weekStart("2026-11-29T01:00:00");
  if (dayKey(sunday) !== "2026-11-23") throw new Error("sunday");
  const t = monday.getTime() / 1000;
  const out = shape({
    main: "a",
    calendars: [{ id: "a", title: "Home", color: "#ff0000", store: "iCloud" }, { id: "b", title: "Holidays", color: "", store: "Other" }],
    events: [{ calendar: "a", title: "", start: t, end: t + 60, allDay: false }, { calendar: "b", title: "x", start: t, end: t, allDay: true }],
  }, monday);
  if (out.events.length !== 1 || out.events[0].title !== "Busy" || out.google) throw new Error("shape");
  if (!isGoogle("daniil@gmail.com", "iCloud")) throw new Error("google");
  if (isGoogle("University", "iCloud")) throw new Error("not google");
  if (colorOf("#0088FFFF") !== "#0088FF") throw new Error("color");
  console.log("calendar ok");
}

if (require.main === module) demo();

module.exports = { CalendarFeed, weekStart, dayKey };
