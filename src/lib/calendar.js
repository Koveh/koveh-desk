const { execFile: execFileCb } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { promisify } = require("util");

const execFile = promisify(execFileCb);
const APPLE_EPOCH = Date.UTC(2001, 0, 1) / 1000;
const DB = path.join(os.homedir(), "Library", "Group Containers", "group.com.apple.calendar", "Calendar.sqlitedb");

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

function fromApple(seconds) {
  if (seconds == null || seconds === "") return null;
  return new Date((Number(seconds) + APPLE_EPOCH) * 1000);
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

class CalendarFeed {
  constructor() {
    this.cache = null;
  }

  async defaultId() {
    try {
      const { stdout } = await execFile("/usr/bin/defaults", ["read", "com.apple.iCal", "defaultCalendarID"], { encoding: "utf8" });
      return stdout.trim();
    } catch (_error) {
      return "";
    }
  }

  async week(start) {
    const monday = weekStart(start);
    const key = dayKey(monday);
    if (this.cache && this.cache.key === key && Date.now() - this.cache.at < 45000) return this.cache.data;
    const data = await this.read(monday);
    this.cache = { key, at: Date.now(), data };
    return data;
  }

  async read(monday) {
    if (!fs.existsSync(DB)) {
      return { ok: false, granted: false, google: false, calendars: [], events: [], error: "Calendar is not on this Mac." };
    }
    const end = new Date(monday);
    end.setDate(monday.getDate() + 7);
    const from = monday.getTime() / 1000 - APPLE_EPOCH - 86400;
    const to = end.getTime() / 1000 - APPLE_EPOCH + 86400;
    const mainId = await this.defaultId();
    let text = "";
    try {
      const { stdout } = await execFile(
        "/usr/bin/sqlite3",
        [
          "-separator",
          "\t",
          DB,
          `SELECT c.UUID, c.title, ifnull(c.color,''), ifnull(s.name,''), ifnull(i.summary,''), ifnull(i.all_day,0), o.occurrence_date, ifnull(o.occurrence_end_date,'')
           FROM OccurrenceCache o
           JOIN CalendarItem i ON i.ROWID = o.event_id
           JOIN Calendar c ON c.ROWID = o.calendar_id
           LEFT JOIN Store s ON s.ROWID = c.store_id
           WHERE o.occurrence_date >= ${from} AND o.occurrence_date < ${to}`,
        ],
        { encoding: "utf8", maxBuffer: 4e6 }
      );
      text = stdout;
    } catch (error) {
      return { ok: false, granted: false, google: false, calendars: [], events: [], error: "Calendar could not be read." };
    }
    const events = [];
    const calendars = new Map();
    try {
      const { stdout } = await execFile(
        "/usr/bin/sqlite3",
        ["-separator", "\t", DB, "SELECT c.UUID, c.title, ifnull(c.color,''), ifnull(s.name,'') FROM Calendar c LEFT JOIN Store s ON s.ROWID = c.store_id"],
        { encoding: "utf8" }
      );
      for (const line of stdout.split("\n")) {
        if (!line) continue;
        const [id, title, color, store] = line.split("\t");
        const google = isGoogle(title, store);
        const main = Boolean(mainId) && id === mainId;
        if (main || google) calendars.set(id, { id, title, google, main, color: colorOf(color) });
      }
    } catch (_error) {
      // Events can still be listed without the name pass.
    }
    for (const line of text.split("\n")) {
      if (!line) continue;
      const [id, title, color, store, summary, allDay, startRaw, endRaw] = line.split("\t");
      const google = isGoogle(title, store);
      const main = Boolean(mainId) && id === mainId;
      if (!main && !google) continue;
      const start = fromApple(startRaw);
      if (!start || start < monday || start >= end) continue;
      const finish = fromApple(endRaw) || start;
      if (!calendars.has(id)) calendars.set(id, { id, title, google, main, color: colorOf(color) });
      events.push({
        id: `${id}:${startRaw}`,
        title: summary || "Busy",
        start: start.toISOString(),
        end: finish.toISOString(),
        allDay: allDay === "1",
        calendar: title,
        google,
        main,
        color: colorOf(color),
      });
    }
    return {
      ok: true,
      granted: true,
      google: [...calendars.values()].some((cal) => cal.google),
      calendars: [...calendars.values()],
      events,
    };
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
  const noon = fromApple(754763400);
  if (!(noon instanceof Date) || Number.isNaN(noon.getTime())) throw new Error("epoch");
  if (!isGoogle("daniil@gmail.com", "iCloud")) throw new Error("google");
  if (isGoogle("University", "iCloud")) throw new Error("not google");
  if (colorOf("#0088FFFF") !== "#0088FF") throw new Error("color");
  console.log("calendar ok");
}

if (require.main === module) demo();

module.exports = { CalendarFeed, weekStart, dayKey };
