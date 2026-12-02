"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");

const DEV_HOST = "127.0.0.1";
const WAIT_MS = 180000;

class DevLauncher {
  constructor() {
    this.electronChild = null;
    this.host = DEV_HOST;
    this.nextChild = null;
    this.port = Number(process.env.PORT || 3000);
    this.root = process.env.KOVEH_DESK_ROOT || path.join(__dirname, "..");
    this.stopped = false;
    this.url = `http://${this.host}:${this.port}`;
  }

  electronBin() {
    return path.join(
      this.root,
      "node_modules",
      "electron",
      "dist",
      "Electron.app",
      "Contents",
      "MacOS",
      "Electron"
    );
  }

  log(message) {
    const text = String(message).endsWith("\n") ? String(message) : `${message}\n`;
    fs.writeSync(1, text);
  }

  nextBin() {
    return path.join(this.root, "node_modules", "next", "dist", "bin", "next");
  }

  spawnLogged(command, args, extraEnv) {
    const child = spawn(command, args, {
      cwd: this.root,
      env: {
        ...process.env,
        PATH: `${path.join(this.root, "node_modules", ".bin")}:/opt/homebrew/opt/node@20/bin:/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ""}`,
        ...(extraEnv || {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => fs.writeSync(1, chunk));
    child.stderr.on("data", (chunk) => fs.writeSync(2, chunk));
    child.on("error", (error) => {
      this.log(`spawn error ${command}: ${error.message}`);
    });
    return child;
  }

  startElectron() {
    this.log(`starting Electron ${this.url}`);
    this.electronChild = this.spawnLogged(this.electronBin(), [".", "--dev"], {
      ELECTRON_DEV: "1",
      ELECTRON_DEV_URL: this.url,
    });
    this.electronChild.on("exit", (code, signal) => {
      this.log(`electron exited code=${code} signal=${signal || ""}`);
      this.stop(code || 0);
    });
  }

  startNext() {
    this.log(`starting Next on ${this.url} with ${process.execPath}`);
    this.nextChild = this.spawnLogged(process.execPath, [
      this.nextBin(),
      "dev",
      "--hostname",
      this.host,
      "--port",
      String(this.port),
    ]);
    this.nextChild.on("exit", (code, signal) => {
      if (this.stopped) {
        return;
      }
      this.log(`next exited code=${code} signal=${signal || ""}`);
      this.stop(code || 1);
    });
  }

  stop(code) {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    const exitCode = Number.isInteger(code) ? code : 0;
    for (const child of [this.electronChild, this.nextChild]) {
      if (child && child.exitCode === null && !child.killed) {
        child.kill("SIGTERM");
      }
    }
    setTimeout(() => process.exit(exitCode), 250);
  }

  waitForNext() {
    this.log(`waiting for GET ${this.url} (${WAIT_MS / 1000}s)`);
    const started = Date.now();
    return new Promise((resolve, reject) => {
      const attempt = () => {
        if (this.stopped) {
          reject(new Error("stopped"));
          return;
        }
        const req = http.get(this.url, { timeout: 2000 }, (res) => {
          res.resume();
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
            this.log(`Next is ready (HTTP ${res.statusCode})`);
            resolve();
            return;
          }
          retry();
        });
        req.on("error", retry);
        req.on("timeout", () => {
          req.destroy();
          retry();
        });
      };
      const retry = () => {
        if (Date.now() - started > WAIT_MS) {
          reject(new Error(`Next did not become ready at ${this.url} within ${WAIT_MS / 1000}s`));
          return;
        }
        setTimeout(attempt, 300);
      };
      attempt();
    });
  }
}

async function main() {
  fs.writeSync(1, `dev.js boot pid=${process.pid} node=${process.version}\n`);
  const launcher = new DevLauncher();
  process.on("SIGINT", () => launcher.stop(0));
  process.on("SIGTERM", () => launcher.stop(0));
  process.on("SIGHUP", () => {});
  launcher.startNext();
  launcher.startElectron();
  await launcher.waitForNext();
}

main().catch((error) => {
  const text = error && error.stack ? error.stack : String(error);
  fs.writeSync(2, `${text}\n`);
  process.exit(1);
});
