"use strict";

// Builds Desk's colour themes from VS Code's own theme files (vendor/vscode-themes, copied
// unchanged from VS Code, MIT). Each theme's workbench colours become Desk's CSS variables:
//   scripts/static-ui/themes.css   html[data-theme="<id>"] { --bg-content: …; … }
//   scripts/static-ui/themes.js    window.DESK_THEMES = [{ id, label, type, preview }]
// "System" (no data-theme) is Light Modern, or Dark Modern when the Mac is dark — VS Code's
// own defaults. Colours a theme leaves out fall back to VS Code's built-in defaults for its type.

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const VENDOR = path.join(ROOT, "vendor", "vscode-themes");
const OUT = path.join(__dirname, "static-ui");

// VS Code's colour-registry defaults (1.87) for the keys Desk reads, per theme type.
const DEFAULTS = {
  dark: {
    foreground: "#CCCCCC", descriptionForeground: "#CCCCCCB3", disabledForeground: "#CCCCCC80",
    errorForeground: "#F48771", focusBorder: "#007FD4", "editor.background": "#1E1E1E",
    "sideBar.background": "#252526", "editorWidget.background": "#252526", "input.background": "#3C3C3C",
    "button.background": "#0E639C", "button.foreground": "#FFFFFF", "button.hoverBackground": "#1177BB",
    "button.secondaryBackground": "#3A3D41", "button.secondaryForeground": "#FFFFFF", "button.secondaryHoverBackground": "#45494E",
    "list.hoverBackground": "#2A2D2E", "list.activeSelectionBackground": "#04395E", "list.activeSelectionForeground": "#FFFFFF",
    "list.inactiveSelectionBackground": "#37373D", "badge.background": "#4D4D4D", "badge.foreground": "#FFFFFF",
    "inputOption.activeBackground": "#007FD466", "inputOption.activeBorder": "#007ACC", "inputOption.activeForeground": "#FFFFFF",
    "checkbox.background": "#3C3C3C", "checkbox.border": "#3C3C3C", "dropdown.background": "#3C3C3C", "dropdown.border": "#3C3C3C",
    "textLink.foreground": "#3794FF", "panel.border": "#80808059", "scrollbarSlider.background": "#79797966",
    "editorWarning.foreground": "#CCA700", "gitDecoration.addedResourceForeground": "#81B88B",
    "titleBar.activeBackground": "#3C3C3C", "titleBar.activeForeground": "#CCCCCC", "menubar.selectionBackground": "#FFFFFF1A",
  },
  light: {
    foreground: "#616161", descriptionForeground: "#717171", disabledForeground: "#61616180",
    errorForeground: "#A1260D", focusBorder: "#0090F1", "editor.background": "#FFFFFF",
    "sideBar.background": "#F3F3F3", "editorWidget.background": "#F3F3F3", "input.background": "#FFFFFF",
    "input.border": "#CECECE",
    "button.background": "#007ACC", "button.foreground": "#FFFFFF", "button.hoverBackground": "#0062A3",
    "button.secondaryBackground": "#5F6A79", "button.secondaryForeground": "#FFFFFF", "button.secondaryHoverBackground": "#4C5561",
    "list.hoverBackground": "#E8E8E8", "list.activeSelectionBackground": "#0060C0", "list.activeSelectionForeground": "#FFFFFF",
    "list.inactiveSelectionBackground": "#E4E6F1", "badge.background": "#C4C4C4", "badge.foreground": "#333333",
    "inputOption.activeBackground": "#0090F133", "inputOption.activeBorder": "#007ACC", "inputOption.activeForeground": "#000000",
    "checkbox.background": "#FFFFFF", "checkbox.border": "#919191", "dropdown.background": "#FFFFFF", "dropdown.border": "#CECECE",
    "textLink.foreground": "#006AB1", "panel.border": "#80808059", "scrollbarSlider.background": "#64646466",
    "editorWarning.foreground": "#BF8803", "gitDecoration.addedResourceForeground": "#587C0C",
    "titleBar.activeBackground": "#DDDDDD", "titleBar.activeForeground": "#333333", "menubar.selectionBackground": "#B8B8B850",
  },
  hcDark: {
    foreground: "#FFFFFF", descriptionForeground: "#FFFFFFB3", disabledForeground: "#A5A5A5",
    errorForeground: "#F48771", focusBorder: "#F38518", contrastBorder: "#6FC3DF", contrastActiveBorder: "#F38518",
    "editor.background": "#000000", "sideBar.background": "#000000", "editorWidget.background": "#0C141F",
    "input.background": "#000000", "button.background": "#000000", "button.foreground": "#FFFFFF", "button.hoverBackground": "#000000",
    "button.secondaryBackground": "#000000", "button.secondaryForeground": "#FFFFFF", "button.secondaryHoverBackground": "#000000",
    "list.hoverBackground": "#00000000", "list.activeSelectionBackground": "#00000000", "list.activeSelectionForeground": "#FFFFFF",
    "list.inactiveSelectionBackground": "#00000000", "badge.background": "#000000", "badge.foreground": "#FFFFFF",
    "inputOption.activeBackground": "#00000000", "inputOption.activeBorder": "#6FC3DF", "inputOption.activeForeground": "#FFFFFF",
    "checkbox.background": "#000000", "dropdown.background": "#000000",
    "textLink.foreground": "#21A6FF", "scrollbarSlider.background": "#6FC3DF99",
    "editorWarning.foreground": "#FFD370", "gitDecoration.addedResourceForeground": "#A1E3AD",
    "titleBar.activeBackground": "#000000", "titleBar.activeForeground": "#FFFFFF", "menubar.selectionBackground": "#00000000",
  },
  hcLight: {
    foreground: "#292929", descriptionForeground: "#292929B3", disabledForeground: "#7F7F7F",
    errorForeground: "#B5200D", focusBorder: "#006BBD", contrastBorder: "#0F4A85", contrastActiveBorder: "#006BBD",
    "editor.background": "#FFFFFF", "sideBar.background": "#FFFFFF", "editorWidget.background": "#FFFFFF",
    "input.background": "#FFFFFF", "button.background": "#0F4A85", "button.foreground": "#FFFFFF", "button.hoverBackground": "#0F4A85",
    "button.secondaryBackground": "#FFFFFF", "button.secondaryForeground": "#292929", "button.secondaryHoverBackground": "#FFFFFF",
    "list.hoverBackground": "#00000000", "list.activeSelectionBackground": "#0F4A851A", "list.activeSelectionForeground": "#292929",
    "list.inactiveSelectionBackground": "#0F4A851A", "badge.background": "#0F4A85", "badge.foreground": "#FFFFFF",
    "inputOption.activeBackground": "#0F4A8533", "inputOption.activeBorder": "#006BBD", "inputOption.activeForeground": "#292929",
    "checkbox.background": "#FFFFFF", "dropdown.background": "#FFFFFF",
    "textLink.foreground": "#0F4A85", "scrollbarSlider.background": "#0F4A8566",
    "editorWarning.foreground": "#895503", "gitDecoration.addedResourceForeground": "#374E06",
    "titleBar.activeBackground": "#FFFFFF", "titleBar.activeForeground": "#292929", "menubar.selectionBackground": "#00000000",
  },
};

const TYPES = { vs: "light", "vs-dark": "dark", "hc-black": "hcDark", "hc-light": "hcLight" };

// JSON with comments and trailing commas, as VS Code writes theme files.
function parseJsonc(text) {
  let out = "";
  let i = 0;
  let str = false;
  while (i < text.length) {
    const c = text[i];
    if (str) {
      out += c;
      if (c === "\\") {
        out += text[i + 1] || "";
        i += 2;
        continue;
      }
      if (c === '"') str = false;
      i += 1;
      continue;
    }
    if (c === '"') {
      str = true;
      out += c;
      i += 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
    } else if (c === "/" && text[i + 1] === "*") {
      i = text.indexOf("*/", i + 2) + 2;
    } else {
      out += c;
      i += 1;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

// Colours of a theme file plus everything it includes (an include is overridden by the includer).
function colorsOf(file) {
  const data = parseJsonc(fs.readFileSync(file, "utf8"));
  const base = data.include ? colorsOf(path.join(path.dirname(file), data.include)) : {};
  return { ...base, ...(data.colors || {}) };
}

function slug(label) {
  return label.toLowerCase().replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function themes() {
  const list = [];
  for (const ext of fs.readdirSync(VENDOR).sort()) {
    const pkgFile = path.join(VENDOR, ext, "package.json");
    if (!fs.existsSync(pkgFile)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    const nlsFile = path.join(VENDOR, ext, "package.nls.json");
    const nls = fs.existsSync(nlsFile) ? JSON.parse(fs.readFileSync(nlsFile, "utf8")) : {};
    for (const t of (pkg.contributes && pkg.contributes.themes) || []) {
      const label = String(t.label).replace(/^%(.+)%$/, (_m, key) => nls[key] || key);
      const type = TYPES[t.uiTheme] || "dark";
      list.push({ id: slug(label), label, type, colors: colorsOf(path.join(VENDOR, ext, t.path)) });
    }
  }
  return list;
}

// VS Code colour (#RGB, #RGBA, #RRGGBB, #RRGGBBAA) as CSS. 8-digit hex is valid CSS already.
function css(value) {
  return String(value);
}

function vars(theme) {
  const d = DEFAULTS[theme.type];
  const c = theme.colors;
  const pick = (...keys) => {
    for (const k of keys) if (c[k]) return c[k];
    for (const k of keys) if (d[k]) return d[k];
    return null;
  };
  const hc = theme.type === "hcDark" || theme.type === "hcLight";
  const border = pick("contrastBorder");
  const fg = pick("foreground", "editor.foreground");
  const v = {
    "color-scheme": theme.type === "light" || theme.type === "hcLight" ? "light" : "dark",
    "--bg-content": pick("editor.background"),
    "--bg-sidebar": pick("sideBar.background"),
    "--sidebar-fg": pick("sideBar.foreground", "foreground"),
    "--sidebar-title": pick("sideBarTitle.foreground", "sideBarSectionHeader.foreground", "foreground"),
    "--sidebar-border": pick("sideBar.border", "contrastBorder", "panel.border") || "transparent",
    "--bg-group": pick("editorWidget.background", "sideBar.background"),
    "--bg-hover": pick("list.hoverBackground"),
    "--bg-press": pick("list.inactiveSelectionBackground"),
    "--bg-select": pick("list.activeSelectionBackground"),
    "--on-select": pick("list.activeSelectionForeground", "foreground"),
    "--select-outline": hc ? pick("contrastActiveBorder", "focusBorder") : "transparent",
    "--bg-field": pick("input.background"),
    "--field-border": pick("input.border", "contrastBorder") || "transparent",
    "--field-fg": pick("input.foreground", "foreground"),
    "--text": fg,
    "--text-2": pick("descriptionForeground"),
    "--text-3": pick("disabledForeground"),
    "--hair": pick("panel.border", "editorGroup.border", "widget.border", "contrastBorder") || "#80808059",
    "--hair-strong": pick("input.border", "checkbox.border", "dropdown.border", "contrastBorder", "panel.border") || "#80808080",
    "--track": pick("checkbox.background", "dropdown.background", "input.background"),
    "--accent": pick("button.background"),
    "--on-accent": pick("button.foreground"),
    "--accent-hover": pick("button.hoverBackground", "button.background"),
    "--button-border": pick("button.border", "contrastBorder") || "transparent",
    "--btn": pick("button.secondaryBackground"),
    "--btn-fg": pick("button.secondaryForeground"),
    "--btn-hover": pick("button.secondaryHoverBackground", "button.secondaryBackground"),
    "--focus-color": pick("focusBorder"),
    "--toggle-bg": pick("inputOption.activeBackground"),
    "--toggle-border": pick("inputOption.activeBorder", "focusBorder"),
    "--toggle-fg": pick("inputOption.activeForeground", "foreground"),
    "--badge-bg": pick("badge.background"),
    "--badge-fg": pick("badge.foreground"),
    "--link": pick("textLink.foreground"),
    "--dropdown-bg": pick("dropdown.background", "input.background"),
    "--dropdown-border": pick("dropdown.border", "contrastBorder") || "transparent",
    "--checkbox-bg": pick("checkbox.background", "dropdown.background"),
    "--checkbox-border": pick("checkbox.border", "dropdown.border", "contrastBorder") || "transparent",
    "--checkbox-fg": pick("checkbox.foreground", "foreground"),
    "--scrollbar": pick("scrollbarSlider.background"),
    "--green": pick("gitDecoration.addedResourceForeground", "terminal.ansiGreen"),
    "--orange": pick("editorWarning.foreground"),
    "--red": pick("errorForeground"),
    "--contrast": border || "transparent",
    "--titlebar-bg": pick("titleBar.activeBackground"),
    "--titlebar-fg": pick("titleBar.activeForeground"),
    "--titlebar-border": pick("titleBar.border", "contrastBorder") || "transparent",
    "--menu-hover": pick("menubar.selectionBackground", "toolbar.hoverBackground"),
    "--menu-hover-outline": hc ? pick("contrastActiveBorder", "focusBorder") : "transparent",
  };
  // An accent that is the page colour (high contrast black buttons) needs its border to show.
  if (hc && !c["button.border"]) v["--button-border"] = border;
  return v;
}

function block(selector, v) {
  return `${selector} {\n${Object.entries(v).filter(([, x]) => x).map(([k, x]) => `  ${k}: ${css(x)};`).join("\n")}\n}\n`;
}

function build() {
  const list = themes();
  const byId = Object.fromEntries(list.map((t) => [t.id, t]));
  const parts = [
    "/* Generated by scripts/vscode-themes.js from VS Code's theme files (vendor/vscode-themes, MIT). Do not edit. */\n",
    "/* System: VS Code's defaults, Light Modern and Dark Modern, following the Mac. */\n",
    block(":root", vars(byId["light-modern"])),
    `@media (prefers-color-scheme: dark) {\n${block(":root:not([data-theme])", vars(byId["dark-modern"])).replace(/^/gm, "  ").trimEnd()}\n}\n`,
  ];
  for (const t of list) parts.push(block(`html[data-theme="${t.id}"]`, vars(t)));
  fs.writeFileSync(path.join(OUT, "themes.css"), parts.join("\n"));
  const order = { light: 0, dark: 1, hcLight: 2, hcDark: 3 };
  const meta = list
    .map((t) => {
      const v = vars(t);
      return {
        id: t.id,
        label: t.label,
        type: t.type,
        dark: t.type === "dark" || t.type === "hcDark",
        preview: { side: v["--bg-sidebar"], bg: v["--bg-content"], accent: v["--accent"], fg: v["--text"], select: v["--bg-select"] },
      };
    })
    .sort((a, b) => order[a.type] - order[b.type] || a.label.localeCompare(b.label));
  fs.writeFileSync(
    path.join(OUT, "themes.js"),
    "// Generated by scripts/vscode-themes.js from VS Code's theme files. Do not edit.\n" +
      `window.DESK_THEMES = ${JSON.stringify(meta, null, 2)};\n`
  );
  return meta;
}

if (require.main === module) {
  const meta = build();
  process.stdout.write(meta.map((t) => `${t.id}\t${t.type}\t${t.label}`).join("\n") + "\n");
}

module.exports = { build };
