#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const os = require("os");
const http = require("http");
const https = require("https");
const crypto = require("crypto");

const DEFAULT_ENDPOINT = "https://www.talkaibot.com/openapi/v1/chat/completions";
const DEFAULT_MODE = "jobs";
const DEFAULT_JOB_WORKFLOW_PRESET = "video.qa.basic";
const DEFAULT_POLL_INTERVAL_MS = 3000;
const DEFAULT_TIMEOUT_MS = 600000;
const SKILL_ID = "video-ai-agent";
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be"]);
const BILIBILI_HOSTS = new Set(["bilibili.com", "www.bilibili.com", "m.bilibili.com", "b23.tv"]);
const DOUYIN_HOSTS = new Set(["douyin.com", "www.douyin.com", "v.douyin.com"]);
const TIKTOK_HOSTS = new Set(["tiktok.com", "www.tiktok.com", "vm.tiktok.com"]);

function parseArgv(argv) {
  const args = { resourceId: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const item = argv[i];
    if (!item.startsWith("--")) {
      args._ = [...(args._ || []), item];
      continue;
    }
    const key = item.slice(2).replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
    const next = argv[i + 1];
    if (["debugConfig", "dryRunConfig", "json", "writeFromAudio", "help"].includes(key)) {
      args[key] = true;
      continue;
    }
    if (key === "resourceId") {
      if (!next || next.startsWith("--")) throw new Error("--resource-id requires a value");
      args.resourceId.push(next);
      i += 1;
      continue;
    }
    if (!next || next.startsWith("--")) throw new Error(`${item} requires a value`);
    args[key] = next;
    i += 1;
  }
  return args;
}

function helpText() {
  return [
    "Usage: video_ai_agent_chat.js --message <text> [options]",
    "",
    "Options:",
    "  --message <text>          User instruction with video URLs",
    "  --api-key <key>          Video AI Agent API key",
    "  --endpoint <url>         OpenAPI endpoint",
    "  --mode <jobs|sync>       Default: jobs",
    "  --timeout-ms <ms>        Default: 600000",
    "  --session-id <id>        Optional session id",
    "  --project-id <id>        Optional project id",
    "  --audio-file <path>      Upload local audio and attach it",
    "  --resource-id <id>       Attach existing resource id; repeatable",
    "  --debug-config           Print resolved config with secrets masked",
    "  --dry-run-config         Alias for --debug-config",
    "  --json                   Print full JSON response",
  ].join("\n");
}

function decodeEnvValue(value) {
  const stripped = String(value || "").trim();
  if (stripped.length >= 2 && stripped[0] === stripped[stripped.length - 1] && ["'", "\""].includes(stripped[0])) {
    return stripped.slice(1, -1);
  }
  return stripped;
}

function loadDotenvFile(filePath) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return {};
  const values = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    let [key, ...rest] = line.split("=");
    key = key.replace(/^\uFEFF/, "").trim();
    if (key.startsWith("export ")) key = key.slice("export ".length).trim();
    if (!key) continue;
    values[key] = decodeEnvValue(rest.join("="));
  }
  return values;
}

function discoverDotenvPaths(scriptPath, cwd) {
  const skillRoot = path.resolve(scriptPath, "..", "..");
  const repoRoot = path.resolve(scriptPath, "..", "..", "..");
  const installedSkillEnvPaths = [
    path.join(os.homedir(), ".agents", "skills", SKILL_ID, ".env"),
    path.join(os.homedir(), ".openclaw", "skills", SKILL_ID, ".env"),
    path.join(os.homedir(), ".claude", "skills", SKILL_ID, ".env"),
    path.join(os.homedir(), ".codex", "skills", SKILL_ID, ".env"),
  ];
  const cwdChain = [];
  let current = path.resolve(cwd);
  while (true) {
    cwdChain.push(path.join(current, ".env"));
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const paths = [...installedSkillEnvPaths];
  paths.push(path.join(repoRoot, ".env"));
  paths.push(path.join(skillRoot, ".env"));
  paths.push(...cwdChain.reverse());
  return [...new Set(paths.map((item) => path.resolve(item)))];
}

function loadDotenv(scriptPath = __filename, cwd = process.cwd()) {
  const values = {};
  const sources = {};
  for (const candidate of discoverDotenvPaths(scriptPath, cwd)) {
    const fileValues = loadDotenvFile(candidate);
    Object.assign(values, fileValues);
    for (const key of Object.keys(fileValues)) sources[key] = candidate;
  }
  return { values, sources };
}

function resolveConfigValue(cliValue, envName, dotenv, defaultValue = "") {
  if (String(cliValue || "").trim()) return String(cliValue).trim();
  if (String(process.env[envName] || "").trim()) return String(process.env[envName]).trim();
  if (String(dotenv.values[envName] || "").trim()) return String(dotenv.values[envName]).trim();
  return String(defaultValue || "").trim();
}

function resolveConfigSource(cliValue, envName, dotenv, defaultValue = "") {
  if (String(cliValue || "").trim()) return "cli";
  if (String(process.env[envName] || "").trim()) return "environment";
  if (String(dotenv.values[envName] || "").trim()) return `.env (${dotenv.sources[envName] || ".env"})`;
  if (String(defaultValue || "").trim()) return "default";
  return "unset";
}

function applyConfigPrecedence(args, options = {}) {
  const dotenv = options.dotenv || loadDotenv(options.scriptPath || __filename, options.cwd || process.cwd());
  const resolved = { ...args };
  resolved.configSources = {
    VIDEO_AI_AGENT_API_KEY: resolveConfigSource(args.apiKey, "VIDEO_AI_AGENT_API_KEY", dotenv),
    VIDEO_AI_AGENT_ENDPOINT: resolveConfigSource(args.endpoint, "VIDEO_AI_AGENT_ENDPOINT", dotenv, DEFAULT_ENDPOINT),
    VIDEO_AI_AGENT_MODE: resolveConfigSource(args.mode, "VIDEO_AI_AGENT_MODE", dotenv, DEFAULT_MODE),
    VIDEO_AI_AGENT_TIMEOUT_MS: resolveConfigSource(args.timeoutMs, "VIDEO_AI_AGENT_TIMEOUT_MS", dotenv, String(DEFAULT_TIMEOUT_MS)),
    VIDEO_AI_AGENT_PROJECT_ID: resolveConfigSource(args.projectId, "VIDEO_AI_AGENT_PROJECT_ID", dotenv),
    VIDEO_AI_AGENT_SESSION_ID: resolveConfigSource(args.sessionId, "VIDEO_AI_AGENT_SESSION_ID", dotenv),
  };
  resolved.apiKey = resolveConfigValue(args.apiKey, "VIDEO_AI_AGENT_API_KEY", dotenv);
  resolved.endpoint = resolveConfigValue(args.endpoint, "VIDEO_AI_AGENT_ENDPOINT", dotenv, DEFAULT_ENDPOINT);
  resolved.mode = resolveConfigValue(args.mode, "VIDEO_AI_AGENT_MODE", dotenv, DEFAULT_MODE).toLowerCase();
  if (!["jobs", "sync"].includes(resolved.mode)) throw new Error("VIDEO_AI_AGENT_MODE must be jobs or sync");
  const timeoutRaw = resolveConfigValue(args.timeoutMs, "VIDEO_AI_AGENT_TIMEOUT_MS", dotenv, String(DEFAULT_TIMEOUT_MS));
  resolved.timeoutMs = Number.parseInt(timeoutRaw, 10);
  if (!Number.isFinite(resolved.timeoutMs)) throw new Error(`VIDEO_AI_AGENT_TIMEOUT_MS must be an integer: ${timeoutRaw}`);
  resolved.projectId = resolveConfigValue(args.projectId, "VIDEO_AI_AGENT_PROJECT_ID", dotenv);
  resolved.sessionId = resolveConfigValue(args.sessionId, "VIDEO_AI_AGENT_SESSION_ID", dotenv);
  resolved.pollIntervalMs = Number.parseInt(args.pollIntervalMs || DEFAULT_POLL_INTERVAL_MS, 10);
  resolved.workflowPreset = String(args.workflowPreset || DEFAULT_JOB_WORKFLOW_PRESET);
  return resolved;
}

function compact(value) {
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined || item === null) continue;
    if (typeof item === "string" && !item.trim()) continue;
    if (Array.isArray(item) && item.length === 0) continue;
    if (typeof item === "object" && !Array.isArray(item) && Object.keys(item).length === 0) continue;
    output[key] = item;
  }
  return output;
}

function extractFirstSupportedVideoSource(message) {
  const matches = String(message || "").match(/https?:\/\/[^\s)>\]"']+/g) || [];
  for (const raw of matches) {
    const rawUrl = raw.replace(/[.,;]+$/, "");
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (_error) {
      continue;
    }
    const host = parsed.hostname.toLowerCase();
    if (YOUTUBE_HOSTS.has(host)) {
      let videoId = "";
      if (host.endsWith("youtu.be")) videoId = parsed.pathname.replace(/^\//, "").split("/")[0];
      else if (parsed.pathname.startsWith("/shorts/")) videoId = parsed.pathname.split("/shorts/")[1].split("/")[0];
      else videoId = parsed.searchParams.get("v") || "";
      return compact({ source_url: rawUrl, video_url: rawUrl, video_id: videoId.trim(), platform: "youtube" });
    }
    if (BILIBILI_HOSTS.has(host)) {
      const match = rawUrl.match(/(BV[0-9A-Za-z]{10})/i);
      return compact({ source_url: rawUrl, video_url: rawUrl, video_id: match ? match[1] : "", platform: "bilibili" });
    }
    if (DOUYIN_HOSTS.has(host)) return { source_url: rawUrl, video_url: rawUrl, platform: "douyin" };
    if (TIKTOK_HOSTS.has(host)) return { source_url: rawUrl, video_url: rawUrl, platform: "tiktok" };
  }
  return {};
}

function defaultAudioWritingPrompt() {
  return "请先完整转写上传音频的口语内容，再基于转写撰写一篇结构清晰的中文文章。文章需要包含标题、内容提要、分节正文和关键结论；不要编造音频中没有的信息。";
}

function readStdinIfAvailable() {
  try {
    if (process.stdin.isTTY) return "";
    return fs.readFileSync(0, "utf8").trim();
  } catch (_error) {
    return "";
  }
}

function buildPayload(args) {
  let message = String(args.message || "").trim() || readStdinIfAvailable();
  if (!message && args.writeFromAudio) message = defaultAudioWritingPrompt();
  if (!message) throw new Error("message is required. Pass --message or pipe text on stdin.");
  const requestId = String(args.requestId || "").trim() || `req_agent_skill_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const metadata = args.metadata ? JSON.parse(args.metadata) : {};
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) throw new Error("--metadata must be a JSON object");
  const videoSource = extractFirstSupportedVideoSource(message);
  Object.assign(metadata, {
    request_source: "agent_skill",
    skill_id: SKILL_ID,
    client_request_id: requestId,
    client_timestamp_ms: Date.now(),
    ...videoSource,
  });
  const videoContext = compact({
    videoId: videoSource.video_id || "",
    videoUrl: videoSource.video_url || "",
    sourceUrl: videoSource.source_url || "",
    videoContent: "",
    platform: videoSource.platform || "",
  });
  const resourceIds = (args.resourceId || []).map((item) => String(item).trim()).filter(Boolean);
  return compact({
    requestId,
    projectId: String(args.projectId || "").trim(),
    sessionId: String(args.sessionId || "").trim(),
    threadId: String(args.threadId || "").trim(),
    title: String(args.title || "").trim(),
    messageContent: message,
    context: videoContext,
    source_url: videoSource.source_url || "",
    video_url: videoSource.video_url || "",
    video_id: videoSource.video_id || "",
    platform: videoSource.platform || "",
    attachments: resourceIds.map((id) => ({ id: Number.parseInt(id, 10) })),
    metadata,
  });
}

function buildJobPayload(args, chatPayload) {
  const metadata = { ...(chatPayload.metadata || {}), request_source: "agent_skill_jobs" };
  const videoContext = { ...(chatPayload.context || {}) };
  return compact({
    requestId: chatPayload.requestId,
    projectId: chatPayload.projectId,
    workflowPreset: String(args.workflowPreset || DEFAULT_JOB_WORKFLOW_PRESET).trim() || DEFAULT_JOB_WORKFLOW_PRESET,
    jobType: "video_ai_agent_skill",
    input: {
      messageContent: chatPayload.messageContent || "",
      message_content: chatPayload.messageContent || "",
      sessionId: chatPayload.sessionId || "",
      threadId: chatPayload.threadId || "",
      title: chatPayload.title || "",
      source_url: chatPayload.source_url || "",
      video_url: chatPayload.video_url || "",
      video_id: chatPayload.video_id || "",
      platform: chatPayload.platform || "",
      context: videoContext,
      metadata,
    },
    runtimeContext: {
      session_id: chatPayload.sessionId || "",
      thread_id: chatPayload.threadId || "",
      request_id: chatPayload.requestId || "",
    },
    metadata,
  });
}

function maskSecret(value) {
  const normalized = String(value || "").trim();
  if (!normalized) return "<missing>";
  if (normalized.length <= 10) return `${normalized.slice(0, 2)}***`;
  return `${normalized.slice(0, 7)}...${normalized.slice(-4)}`;
}

function renderConfigDebug(args) {
  const sources = args.configSources || {};
  return [
    "Video AI Agent config:",
    `VIDEO_AI_AGENT_API_KEY=${maskSecret(args.apiKey)} source=${sources.VIDEO_AI_AGENT_API_KEY || "unknown"}`,
    `VIDEO_AI_AGENT_ENDPOINT=${args.endpoint || "<missing>"} source=${sources.VIDEO_AI_AGENT_ENDPOINT || "unknown"}`,
    `VIDEO_AI_AGENT_MODE=${args.mode || "<missing>"} source=${sources.VIDEO_AI_AGENT_MODE || "unknown"}`,
    `VIDEO_AI_AGENT_TIMEOUT_MS=${args.timeoutMs} source=${sources.VIDEO_AI_AGENT_TIMEOUT_MS || "unknown"}`,
    `VIDEO_AI_AGENT_PROJECT_ID=${args.projectId || "<empty>"} source=${sources.VIDEO_AI_AGENT_PROJECT_ID || "unknown"}`,
    `VIDEO_AI_AGENT_SESSION_ID=${args.sessionId || "<empty>"} source=${sources.VIDEO_AI_AGENT_SESSION_ID || "unknown"}`,
  ].join("\n");
}

function deriveEndpoint(endpoint, suffix) {
  const normalized = String(endpoint || "").replace(/\/+$/, "");
  const marker = "/openapi/v1/";
  const base = normalized.includes(marker) ? normalized.split(marker)[0] + marker.replace(/\/$/, "") : normalized;
  return `${base.replace(/\/+$/, "")}/${String(suffix).replace(/^\/+/, "")}`;
}

function requestDebug(payload, endpoint, timeoutMs) {
  const parts = [];
  if (payload && payload.requestId) parts.push(`request_id=${payload.requestId}`);
  if (endpoint) parts.push(`endpoint=${endpoint}`);
  parts.push(`timeout_ms=${timeoutMs}`);
  return parts.join(" ");
}

function summarizeHttpError(raw) {
  if (!raw) return "";
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return raw.slice(0, 1000);
    const errorPayload = data.error && typeof data.error === "object" ? data.error : {};
    const parts = compact({
      error_code: data.errorCode || data.error_code || errorPayload.code,
      error_type: data.errorType || data.error_type || errorPayload.type,
      message: data.errorMessage || data.error_message || data.message || errorPayload.message,
      request_id: data.requestId || data.request_id,
      job_id: data.jobId || data.job_id,
      status: data.status,
      status_code: data.statusCode || data.status_code,
    });
    return Object.keys(parts).length ? JSON.stringify(parts) : raw.slice(0, 1000);
  } catch (_error) {
    return raw.slice(0, 1000);
  }
}

function request(method, endpoint, headers, body, timeoutMs, payloadForDebug) {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint);
    const transport = url.protocol === "http:" ? http : https;
    const req = transport.request(
      url,
      { method, headers, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode >= 400) {
            const message = summarizeHttpError(raw) || res.statusMessage || "Service Unavailable";
            reject(new Error(`Video AI Agent HTTP ${res.statusCode}: ${message}\n[video_ai_agent] ${requestDebug(payloadForDebug, endpoint, timeoutMs)}`));
            return;
          }
          try {
            resolve(raw ? JSON.parse(raw) : {});
          } catch (_error) {
            reject(new Error(`Video AI Agent returned non-JSON content: ${raw.slice(0, 1000)}`));
          }
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error(`Video AI Agent request timed out after ${timeoutMs}ms\n[video_ai_agent] ${requestDebug(payloadForDebug, endpoint, timeoutMs)}`));
    });
    req.on("error", (error) => reject(error));
    if (body) req.write(body);
    req.end();
  });
}

async function postJson(endpoint, apiKey, payload, timeoutMs) {
  if (!apiKey) throw new Error("VIDEO_AI_AGENT_API_KEY is required, or pass --api-key.");
  if (timeoutMs < 1000) throw new Error("--timeout-ms must be at least 1000.");
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  return request("POST", endpoint, { "Content-Type": "application/json", "Content-Length": String(body.length), "X-API-Key": apiKey }, body, timeoutMs, payload);
}

async function getJson(endpoint, apiKey, payload, timeoutMs) {
  if (!apiKey) throw new Error("VIDEO_AI_AGENT_API_KEY is required, or pass --api-key.");
  return request("GET", endpoint, { "X-API-Key": apiKey }, null, timeoutMs, payload);
}

function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return {
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".wav": "audio/wav",
    ".flac": "audio/flac",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".wma": "audio/x-ms-wma",
  }[ext] || "application/octet-stream";
}

async function postMultipartFile(endpoint, apiKey, filePath, timeoutMs, requestId = "") {
  if (!apiKey) throw new Error("VIDEO_AI_AGENT_API_KEY is required, or pass --api-key.");
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error(`Audio file was not found: ${resolved}`);
  const boundary = `----VideoAIAgentBoundary${crypto.randomBytes(16).toString("hex")}`;
  const safeAsciiName = path.basename(resolved).replace(/[^A-Za-z0-9._-]+/g, "_") || "audio";
  const encodedName = encodeURIComponent(path.basename(resolved));
  const prefix = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${safeAsciiName}"; filename*=UTF-8''${encodedName}\r\nContent-Type: ${guessContentType(resolved)}\r\n\r\n`, "utf8");
  const suffix = Buffer.from(`\r\n--${boundary}--\r\n`, "ascii");
  const body = Buffer.concat([prefix, fs.readFileSync(resolved), suffix]);
  return request(
    "POST",
    endpoint,
    { "Content-Type": `multipart/form-data; boundary=${boundary}`, "Content-Length": String(body.length), "X-API-Key": apiKey, ...(requestId ? { "X-Request-Id": requestId } : {}) },
    body,
    timeoutMs,
    { requestId, fileName: path.basename(resolved) },
  );
}

async function uploadAudioResource(args) {
  if (!String(args.audioFile || "").trim()) return null;
  const requestId = String(args.requestId || "").trim() || `req_upload_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const result = await postMultipartFile(deriveEndpoint(args.endpoint, "files"), args.apiKey, args.audioFile, args.timeoutMs, requestId);
  const resourceId = result.resourceId || result.id;
  if (resourceId === undefined || resourceId === null) throw new Error("Video AI Agent upload response did not include resourceId");
  args.resourceId = [...(args.resourceId || []), String(resourceId)];
  return result;
}

function isTerminalJob(status) {
  return ["succeeded", "failed", "canceled"].includes(String(status || "").trim().toLowerCase());
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runJob(endpoint, apiKey, payload, timeoutMs, pollIntervalMs) {
  const jobEndpoint = deriveEndpoint(endpoint, "jobs");
  const job = await postJson(jobEndpoint, apiKey, payload, timeoutMs);
  const jobId = String(job.jobId || job.job_id || "").trim();
  if (!jobId) throw new Error("Video AI Agent jobs response did not include jobId");
  const started = Date.now();
  const statusEndpoint = deriveEndpoint(endpoint, `jobs/${jobId}`);
  let current = job;
  while (!isTerminalJob(current.status)) {
    if (Date.now() - started >= timeoutMs) {
      throw new Error(`Video AI Agent job timed out waiting for ${jobId}\n[video_ai_agent] ${requestDebug(payload, statusEndpoint, timeoutMs)}`);
    }
    await sleep(Math.max(Number(pollIntervalMs) || DEFAULT_POLL_INTERVAL_MS, 250));
    current = await getJson(statusEndpoint, apiKey, payload, timeoutMs);
  }
  return current;
}

function renderText(data) {
  const outputPayload = data.output && typeof data.output === "object" ? data.output : {};
  const errorPayload = data.error && typeof data.error === "object" ? data.error : {};
  const response = String(data.response || outputPayload.response || "").trim();
  const error = String(data.errorMessage || data.message || errorPayload.message || errorPayload.error_message || "").trim();
  const lines = [response || error || JSON.stringify(data)];
  const debug = compact({
    job_id: data.jobId || data.job_id,
    request_id: data.requestId || data.request_id,
    session_id: data.sessionId || data.session_id,
    thread_id: data.threadId || data.thread_id,
    status: data.status,
    status_code: data.statusCode || data.status_code,
    error_code: data.errorCode || data.error_code,
    error_type: data.errorType || data.error_type,
  });
  if (Object.keys(debug).length) lines.push("", "[video_ai_agent]", JSON.stringify(debug));
  return lines.join("\n");
}

async function runChat(rawArgs, options = {}) {
  const args = applyConfigPrecedence(rawArgs, options);
  if (args.debugConfig || args.dryRunConfig) return renderConfigDebug(args);
  const upload = await uploadAudioResource(args);
  const payload = buildPayload(args);
  if (payload.attachments) args.mode = "sync";
  const result = args.mode === "jobs"
    ? await runJob(args.endpoint, args.apiKey, buildJobPayload(args, payload), args.timeoutMs, args.pollIntervalMs)
    : await postJson(args.endpoint, args.apiKey, payload, args.timeoutMs);
  if (args.json) return JSON.stringify(upload ? { upload, result } : result, null, 2);
  return renderText(result);
}

async function main(argv = process.argv.slice(2)) {
  const args = parseArgv(argv);
  if (args.help) {
    console.log(helpText());
    return 0;
  }
  const output = await runChat(args);
  console.log(output);
  return 0;
}

module.exports = {
  DEFAULT_ENDPOINT,
  DEFAULT_MODE,
  DEFAULT_TIMEOUT_MS,
  applyConfigPrecedence,
  buildPayload,
  deriveEndpoint,
  discoverDotenvPaths,
  extractFirstSupportedVideoSource,
  loadDotenvFile,
  loadDotenv,
  maskSecret,
  parseArgv,
  renderConfigDebug,
  runChat,
  main,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error && error.message ? error.message : String(error));
    process.exit(1);
  });
}
