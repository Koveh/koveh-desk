const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gazeBridge", {
  click: (point) => ipcRenderer.invoke("gaze:click", point),
  drag: (phase, point) => ipcRenderer.invoke("gaze:drag", phase, point),
  key: (name) => ipcRenderer.invoke("gaze:key", name),
  interactive: (on) => ipcRenderer.send("gaze:interactive", Boolean(on)),
  loadSamples: () => ipcRenderer.invoke("gaze:samples-load"),
  move: (point) => ipcRenderer.invoke("gaze:move", point),
  onCommand: (fn) => ipcRenderer.on("gaze:command", (_event, cmd) => fn(cmd)),
  report: (payload) => ipcRenderer.send("gaze:frame", payload),
  saveSamples: (rows) => ipcRenderer.send("gaze:samples-save", rows),
  scroll: (dy, dx) => ipcRenderer.send("gaze:scroll", dy, dx || 0),
});
