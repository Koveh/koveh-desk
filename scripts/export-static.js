"use strict";

const fs = require("fs");
const path = require("path");

class StaticExport {
  constructor() {
    this.root = path.join(__dirname, "..");
    this.src = path.join(__dirname, "static-ui");
    this.out = path.join(this.root, "out");
    this.font = path.join(this.root, "public", "fonts", "Geist-SemiBold.woff2");
  }

  copy(from, to) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }

  run() {
    // Colour themes from VS Code's theme files (vendor/vscode-themes) -> themes.css / themes.js.
    require("./vscode-themes").build();
    fs.mkdirSync(this.out, { recursive: true });
    this.copy(path.join(this.src, "index.html"), path.join(this.out, "index.html"));
    this.copy(path.join(this.src, "app.css"), path.join(this.out, "app.css"));
    for (const name of ["themes.css", "themes.js", "pages.js", "markdown.js", "board.js", "write.js", "work.js", "tv.js", "vpn.js", "translate.js", "prompts.js", "screentr.html", "app.js", "sounds.js", "hud.html", "hud.css", "hud.js", "live.html", "live.css", "live.js", "bot.js", "bot-engine.js", "dock.html"]) {
      this.copy(path.join(this.src, name), path.join(this.out, name));
    }
    const cuelume = path.join(this.root, "node_modules", "cuelume", "dist");
    fs.rmSync(path.join(this.out, "vendor", "cuelume"), { recursive: true, force: true });
    fs.cpSync(cuelume, path.join(this.out, "vendor", "cuelume"), {
      recursive: true,
      filter: (from) => !from.endsWith(".d.ts") && !from.endsWith(".map"),
    });
    if (fs.existsSync(this.font)) {
      this.copy(this.font, path.join(this.out, "fonts", "Geist-SemiBold.woff2"));
    }
    process.stdout.write(`${this.out}\n`);
  }
}

new StaticExport().run();
