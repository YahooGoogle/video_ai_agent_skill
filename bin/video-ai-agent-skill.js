#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const childProcess = require("child_process");
const chatClient = require("../video-ai-agent/scripts/video_ai_agent_chat.js");

const SKILL_NAME = "video-ai-agent";
const DEFAULT_BASE_URL = "https://www.talkaibot.com";
const DEFAULT_ENDPOINT = `${DEFAULT_BASE_URL}/openapi/v1/chat/completions`;
const TARGET_CHOICES = new Set(["auto", "codex", "claude", "agents", "workbuddy", "qoderwork", "doubao", "openclaw", "all"]);

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (!item.startsWith("--")) {
      args._.push(item);
      continue;
    }
    const key = item.slice(2).replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
    if (["copy", "dryRun", "help", "json"].includes(key)) {
      args[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) throw new Error(`${item} requires a value`);
    args[key] = next;
    i += 1;
  }
  return args;
}

function usage() {
  return [
    "Usage: video-ai-agent-skill <command> [options]",
    "",
    "Commands:",
    "  install --target auto --copy",
    "  setup --api-key <key> --base-url https://www.talkaibot.com",
    "  doctor --target auto",
    "  chat --message \"Summarize: <url>\"",
    "",
    "Install targets: auto, codex, claude, agents, workbuddy, qoderwork, doubao, openclaw, all",
  ].join("\n");
}

function home() {
  return os.homedir();
}

function knownRoots() {
  const agentRoot = path.join(home(), ".agents", "skills");
  const openclawHome = process.env.OPENCLAW_HOME ? path.resolve(process.env.OPENCLAW_HOME) : home();
  return {
    codex: path.join(home(), ".codex", "skills"),
    claude: path.join(home(), ".claude", "skills"),
    agents: agentRoot,
    workbuddy: agentRoot,
    qoderwork: agentRoot,
    doubao: agentRoot,
    openclaw: path.join(openclawHome, ".openclaw", "skills"),
  };
}

function uniqueTargets(targets) {
  const seen = new Set();
  const output = [];
  for (const item of targets) {
    const key = path.resolve(item.root);
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(item);
  }
  return output;
}

function selectedRoots(target = "auto") {
  if (!TARGET_CHOICES.has(target)) throw new Error(`Unsupported target: ${target}`);
  const roots = knownRoots();
  if (target === "all") {
    return uniqueTargets(Object.entries(roots).map(([name, root]) => ({ name, root })));
  }
  if (target === "auto") {
    const existing = Object.entries(roots)
      .filter(([_name, root]) => fs.existsSync(root) && fs.statSync(root).isDirectory())
      .map(([name, root]) => ({ name, root }));
    return existing.length ? uniqueTargets(existing) : [{ name: "codex", root: roots.codex }];
  }
  return [{ name: target, root: roots[target] }];
}

function packageRoot() {
  return path.resolve(__dirname, "..");
}

function resolveSkillSource(source) {
  const candidate = source ? path.resolve(source.replace(/^file:\/\//, "")) : path.join(packageRoot(), SKILL_NAME);
  if (fs.existsSync(path.join(candidate, "SKILL.md"))) return candidate;
  const nested = path.join(candidate, SKILL_NAME);
  if (fs.existsSync(path.join(nested, "SKILL.md"))) return nested;
  throw new Error(`Skill source not found: ${candidate}`);
}

async function materializeSkillSource(source) {
  if (!/^https?:\/\//i.test(String(source || ""))) {
    return { source: resolveSkillSource(source), cleanup: null };
  }
  const response = await fetch(source);
  if (!response.ok) throw new Error(`Failed to download skill source: HTTP ${response.status}`);
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "video-ai-agent-skill-"));
  const archivePath = path.join(tempRoot, "source.zip");
  const extractPath = path.join(tempRoot, "extracted");
  fs.writeFileSync(archivePath, Buffer.from(await response.arrayBuffer()));
  fs.mkdirSync(extractPath, { recursive: true });
  if (process.platform === "win32") {
    childProcess.execFileSync("powershell.exe", [
      "-NoProfile",
      "-Command",
      `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractPath.replace(/'/g, "''")}' -Force`,
    ], { stdio: "ignore" });
  } else {
    childProcess.execFileSync("unzip", ["-q", archivePath, "-d", extractPath], { stdio: "ignore" });
  }
  return {
    source: resolveSkillSource(extractPath),
    cleanup: () => fs.rmSync(tempRoot, { recursive: true, force: true }),
  };
}

function readExistingEnv(destination) {
  const envPath = path.join(destination, ".env");
  return fs.existsSync(envPath) ? fs.readFileSync(envPath) : null;
}

function copyDirectory(source, destination) {
  fs.cpSync(source, destination, { recursive: true });
}

async function installSkill(args) {
  const target = String(args.target || "auto").toLowerCase();
  const materialized = await materializeSkillSource(args.source);
  const source = materialized.source;
  const roots = selectedRoots(target);
  const seedEnv = roots.map((item) => readExistingEnv(path.join(item.root, SKILL_NAME))).find(Boolean) || null;
  const actions = [];
  for (const item of roots) {
    const destination = path.join(item.root, SKILL_NAME);
    const existingEnv = readExistingEnv(destination);
    const envContent = existingEnv || seedEnv;
    actions.push({ target: item.name, destination, envContent });
    if (args.dryRun) continue;
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.rmSync(destination, { recursive: true, force: true });
    copyDirectory(source, destination);
    if (envContent) fs.writeFileSync(path.join(destination, ".env"), envContent);
  }
  const lines = ["Video AI Agent Skill Installer", `Source: ${source}`];
  for (const action of actions) {
    lines.push(`${args.dryRun ? "[dry-run] Would install" : "Installed"} ${action.target}: ${action.destination}${action.envContent ? " (preserved .env)" : ""}`);
  }
  if (!args.dryRun) {
    lines.push("", "Next steps:", "1. Run: node ./bin/video-ai-agent-skill.js setup --api-key <key>", "2. Start a new Agent session so the skill is discovered.");
  }
  if (materialized.cleanup) materialized.cleanup();
  return lines.join("\n");
}

function resolveEndpoint(args) {
  if (args.endpoint) return String(args.endpoint).trim();
  const baseUrl = String(args.baseUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, "");
  return baseUrl.endsWith("/openapi/v1/chat/completions") ? baseUrl : `${baseUrl}/openapi/v1/chat/completions`;
}

function envFileContent(args) {
  const lines = [
    `VIDEO_AI_AGENT_API_KEY=${String(args.apiKey || "").trim()}`,
    `VIDEO_AI_AGENT_ENDPOINT=${resolveEndpoint(args)}`,
    `VIDEO_AI_AGENT_MODE=${String(args.mode || "jobs").trim()}`,
    `VIDEO_AI_AGENT_TIMEOUT_MS=${String(args.timeoutMs || "600000").trim()}`,
    `VIDEO_AI_AGENT_PROJECT_ID=${String(args.projectId || "").trim()}`,
    `VIDEO_AI_AGENT_SESSION_ID=${String(args.sessionId || "").trim()}`,
  ];
  return `${lines.join("\n")}\n`;
}

function setupSkill(args) {
  if (!String(args.apiKey || "").trim()) throw new Error("--api-key is required");
  const target = String(args.target || "auto").toLowerCase();
  const roots = selectedRoots(target);
  const content = envFileContent(args);
  const lines = ["Video AI Agent Skill Setup"];
  for (const item of roots) {
    const destination = path.join(item.root, SKILL_NAME);
    const envPath = path.join(destination, ".env");
    if (!fs.existsSync(destination)) {
      lines.push(`Skipped ${item.name}: ${destination} does not exist. Run install first.`);
      continue;
    }
    if (!args.dryRun) fs.writeFileSync(envPath, content, { encoding: "utf8" });
    lines.push(`${args.dryRun ? "[dry-run] Would write" : "Configured"} ${item.name}: ${envPath}`);
  }
  lines.push(`API key: ${chatClient.maskSecret(args.apiKey)}`);
  return lines.join("\n");
}

function readEnvForDoctor(destination) {
  const envPath = path.join(destination, ".env");
  const dotenv = chatClient.loadDotenvFile ? chatClient.loadDotenvFile(envPath) : {};
  if (!fs.existsSync(envPath)) return { envPath, values: {} };
  const values = {};
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const [key, ...rest] = line.split("=");
    values[key.trim()] = rest.join("=").trim().replace(/^['"]|['"]$/g, "");
  }
  return { envPath, values: dotenv && Object.keys(dotenv).length ? dotenv : values };
}

function doctor(args) {
  const target = String(args.target || "auto").toLowerCase();
  const roots = selectedRoots(target);
  const report = {
    node: process.version,
    packageRoot: packageRoot(),
    targets: roots.map((item) => {
      const destination = path.join(item.root, SKILL_NAME);
      const { envPath, values } = readEnvForDoctor(destination);
      return {
        target: item.name,
        skillPath: destination,
        installed: fs.existsSync(path.join(destination, "SKILL.md")),
        envPath,
        apiKey: chatClient.maskSecret(values.VIDEO_AI_AGENT_API_KEY || process.env.VIDEO_AI_AGENT_API_KEY || ""),
        endpoint: values.VIDEO_AI_AGENT_ENDPOINT || process.env.VIDEO_AI_AGENT_ENDPOINT || DEFAULT_ENDPOINT,
        mode: values.VIDEO_AI_AGENT_MODE || process.env.VIDEO_AI_AGENT_MODE || "jobs",
      };
    }),
  };
  if (args.json) return JSON.stringify(report, null, 2);
  const lines = [`Video AI Agent Skill Doctor`, `Node: ${report.node}`];
  for (const item of report.targets) {
    lines.push(`${item.target}: ${item.installed ? "installed" : "missing"} at ${item.skillPath}`);
    lines.push(`  env: ${item.envPath}`);
    lines.push(`  apiKey: ${item.apiKey}`);
    lines.push(`  endpoint: ${item.endpoint}`);
    lines.push(`  mode: ${item.mode}`);
  }
  return lines.join("\n");
}

async function main(argv = process.argv.slice(2)) {
  const command = argv[0] || "help";
  if (command === "chat") {
    const chatArgs = chatClient.parseArgv(argv.slice(1));
    return chatClient.runChat(chatArgs, { scriptPath: path.join(packageRoot(), SKILL_NAME, "scripts", "video_ai_agent_chat.js") });
  }
  const args = parseArgs(argv.slice(1));
  if (command === "help" || args.help) return usage();
  if (command === "install") return installSkill(args);
  if (command === "setup") return setupSkill(args);
  if (command === "doctor") return doctor(args);
  throw new Error(`Unknown command: ${command}`);
}

module.exports = {
  DEFAULT_ENDPOINT,
  envFileContent,
  installSkill,
  knownRoots,
  main,
  selectedRoots,
  setupSkill,
};

if (require.main === module) {
  main().then((output) => {
    console.log(output);
  }).catch((error) => {
    console.error(error && error.message ? error.message : String(error));
    process.exit(1);
  });
}
