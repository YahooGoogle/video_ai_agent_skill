const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const cli = require("../bin/video-ai-agent-skill.js");
const chat = require("../video-ai-agent/scripts/video_ai_agent_chat.js");

test("maskSecret hides API key middle", () => {
  assert.equal(chat.maskSecret("vag_sk_live_abcdefghijklmnopqrstuvwxyz"), "vag_sk_...wxyz");
});

test("buildPayload extracts supported YouTube source", () => {
  const payload = chat.buildPayload({
    message: "Summarize https://www.youtube.com/watch?v=N9iLEhievoM",
    requestId: "req_test",
    resourceId: [],
  });
  assert.equal(payload.platform, "youtube");
  assert.equal(payload.video_id, "N9iLEhievoM");
  assert.equal(payload.context.sourceUrl, "https://www.youtube.com/watch?v=N9iLEhievoM");
});

test("setup writes the exact chat endpoint once", () => {
  assert.equal(cli.DEFAULT_ENDPOINT, chat.DEFAULT_ENDPOINT);
  for (const baseUrl of [undefined, "https://www.talkaibot.com/", chat.DEFAULT_ENDPOINT + "/"]) {
    assert.ok(cli.envFileContent({ baseUrl }).split("\n").includes(`VIDEO_AI_AGENT_ENDPOINT=${chat.DEFAULT_ENDPOINT}`));
  }
});

test("envFileContent writes compatible variable names", () => {
  const content = cli.envFileContent({
    apiKey: "vag_sk_test",
    baseUrl: "https://www.talkaibot.com/openapi/v1/chat/completions",
    mode: "jobs",
  });
  assert.match(content, /VIDEO_AI_AGENT_API_KEY=vag_sk_test/);
  assert.match(content, /VIDEO_AI_AGENT_ENDPOINT=https:\/\/www\.talkaibot\.com\/openapi\/v1\/chat\/completions/);
  assert.match(content, /VIDEO_AI_AGENT_MODE=jobs/);
});

test("discoverDotenvPaths includes installed skill env fallbacks after repo paths", () => {
  const paths = chat.discoverDotenvPaths(
    path.join("C:", "repo", "video-ai-agent", "scripts", "video_ai_agent_chat.js"),
    path.join("C:", "repo"),
  );
  assert.ok(paths.some((item) => item.endsWith(path.join(".codex", "skills", "video-ai-agent", ".env"))));
  assert.ok(paths.some((item) => item.endsWith(path.join(".agents", "skills", "video-ai-agent", ".env"))));
});

test("loadDotenv falls back to installed codex skill env from checkout", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "vag-env-"));
  const originalHome = process.env.HOME;
  const originalUserProfile = process.env.USERPROFILE;
  process.env.HOME = temp;
  process.env.USERPROFILE = temp;
  try {
    const repo = path.join(temp, "repo");
    const scriptPath = path.join(repo, "video-ai-agent", "scripts", "video_ai_agent_chat.js");
    const installed = path.join(temp, ".codex", "skills", "video-ai-agent");
    fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
    fs.mkdirSync(installed, { recursive: true });
    fs.writeFileSync(path.join(installed, ".env"), "VIDEO_AI_AGENT_API_KEY=vag_sk_installed\n");

    let dotenv = chat.loadDotenv(scriptPath, repo);
    assert.equal(dotenv.values.VIDEO_AI_AGENT_API_KEY, "vag_sk_installed");
    assert.ok(dotenv.sources.VIDEO_AI_AGENT_API_KEY.endsWith(path.join(".codex", "skills", "video-ai-agent", ".env")));

    fs.writeFileSync(path.join(repo, ".env"), "VIDEO_AI_AGENT_API_KEY=vag_sk_repo\n");
    dotenv = chat.loadDotenv(scriptPath, repo);
    assert.equal(dotenv.values.VIDEO_AI_AGENT_API_KEY, "vag_sk_repo");
  } finally {
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (originalUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = originalUserProfile;
  }
});

test("installSkill copies skill and preserves existing env", async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "vag-cli-"));
  const root = path.join(temp, ".agents", "skills");
  const destination = path.join(root, "video-ai-agent");
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, ".env"), "VIDEO_AI_AGENT_API_KEY=vag_sk_existing\n");

  const originalHome = process.env.HOME;
  const originalUserProfile = process.env.USERPROFILE;
  process.env.HOME = temp;
  process.env.USERPROFILE = temp;
  try {
    const output = await cli.installSkill({ target: "agents", source: path.join(__dirname, ".."), dryRun: false });
    assert.match(output, /Installed agents:/);
    assert.equal(fs.readFileSync(path.join(destination, ".env"), "utf8"), "VIDEO_AI_AGENT_API_KEY=vag_sk_existing\n");
    assert.ok(fs.existsSync(path.join(destination, "SKILL.md")));
  } finally {
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (originalUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = originalUserProfile;
  }
});

test("installSkill dry-run does not write destination", async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "vag-cli-"));
  const originalHome = process.env.HOME;
  const originalUserProfile = process.env.USERPROFILE;
  process.env.HOME = temp;
  process.env.USERPROFILE = temp;
  try {
    const output = await cli.installSkill({ target: "codex", source: path.join(__dirname, ".."), dryRun: true });
    assert.match(output, /\[dry-run\] Would install codex:/);
    assert.equal(fs.existsSync(path.join(temp, ".codex", "skills", "video-ai-agent")), false);
  } finally {
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (originalUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = originalUserProfile;
  }
});
