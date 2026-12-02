import { bind, play, setEnabled, setTheme, unlock } from "./vendor/cuelume/index.js";

// Interface sounds (cuelume, "press" material). app.js marks elements with data-cuelume-*
// attributes; bind() is delegated, so re-rendered nodes keep working.
setTheme("press");
bind();

window.deskSounds = {
  play,
  setEnabled(on) {
    setEnabled(Boolean(on));
    if (on) unlock();
  },
};

if (window.desk && window.desk.getSettings) {
  window.desk.getSettings().then((prefs) => setEnabled(prefs.uiSounds !== false));
}
