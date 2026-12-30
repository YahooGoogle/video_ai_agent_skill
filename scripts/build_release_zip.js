#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const staging = path.join(dist, "video-ai-agent-skill");
const zipPath = path.join(dist, "video-ai-agent-skill-latest.zip");

fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });

for (const item of [...require("../package.json").files, "package.json"]) {
  const dest = path.join(staging, item);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(root, item), dest);
}

fs.rmSync(zipPath, { force: true });
if (process.platform === "win32") {
  childProcess.execFileSync("powershell.exe", [
    "-NoProfile",
    "-Command",
    `Compress-Archive -Path '${staging.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
  ], { stdio: "inherit" });
} else {
  childProcess.execFileSync("zip", ["-qr", zipPath, "."], { cwd: staging, stdio: "inherit" });
}

console.log(`Built ${zipPath}`);
