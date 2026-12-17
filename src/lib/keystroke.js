const { execFile } = require("child_process");

// ⌘C / ⌘V in the app in front. Posted as a key event, which needs only Accessibility; going
// through System Events would need a second permission (Automation) for the same thing.
const CODES = { c: 8, v: 9 };

function command(letter) {
  const script = `ObjC.import('CoreGraphics');
[true, false].forEach((down) => {
  const e = $.CGEventCreateKeyboardEvent(null, ${CODES[letter]}, down);
  $.CGEventSetFlags(e, ${0x100000});
  $.CGEventPost($.kCGHIDEventTap, e);
});`;
  return new Promise((resolve) => {
    execFile("/usr/bin/osascript", ["-l", "JavaScript", "-e", script], { timeout: 2000 }, (error) => resolve(!error));
  });
}

module.exports = { command };
