# Video AI Agent Skill — Installation Guide

## For Humans

Copy this to your AI agent:

```text
帮我安装并配置 Video AI Agent Skill。请执行：
if (!(Test-Path "$env:USERPROFILE\.video-ai-agent-skill\public-repo\.git")) { git clone https://github.com/YahooGoogle/video_ai_agent_skill.git "$env:USERPROFILE\.video-ai-agent-skill\public-repo" }
Set-Location "$env:USERPROFILE\.video-ai-agent-skill\public-repo"
git pull --ff-only
node .\bin\video-ai-agent-skill.js install --target auto --copy
然后如果我提供了 API Key，请执行：
node .\bin\video-ai-agent-skill.js setup --base-url "https://www.talkaibot.com" --api-key "<把我的 API Key 放这里>"
安装完成后，请读取 video-ai-agent 的 SKILL.md，告诉我它可以做什么，并给我 5 个可以直接复制使用的视频提问。
```

Security-conscious? Ask the agent to preview the install first:

```text
帮我预览安装 Video AI Agent Skill，不要改文件。请执行：
node .\bin\video-ai-agent-skill.js install --target auto --copy --dry-run
```

After installation, configure your API key without editing files:

```powershell
node .\bin\video-ai-agent-skill.js setup --base-url "https://www.talkaibot.com" --api-key "vag_sk_live_xxx"
```

New users receive a USD 10 free credit for initial testing. Usage and remaining balance are shown in the Video AI Agent console.

---

## For AI Agents

### Goal

Install the `video-ai-agent` folder-based skill so Codex, Claude Code, WorkBuddy, QoderWork, Doubao, or another compatible coding agent can call Video AI Agent OpenAPI for online video summarization, transcript cleanup, comparison, and Q&A.

This installer does not install video downloaders, local ASR, GPU dependencies, or platform scrapers. The user's agent calls the online API; the backend handles video parsing, transcription, cleanup, and summarization.

### Boundaries

Stay within these limits:

- Do not install system packages.
- Do not ask for or store API keys in the repository.
- Store API keys in the installed skill `.env` file, not in the cloned repo, unless the user explicitly asks otherwise.
- Do not commit secrets.
- Do not modify projects in the user's current workspace except the dedicated install checkout under the user's home directory.
- Do not overwrite unrelated skill folders.
- If a destination skill folder already exists, replace only `video-ai-agent`.

### Directory Rules

Use dedicated directories:

| Purpose | Directory | Example |
| --- | --- | --- |
| Installer checkout | `~/.video-ai-agent-skill/public-repo` | cloned GitHub repo |
| Codex skill | `~/.codex/skills/video-ai-agent` | `SKILL.md`, `scripts/`, `references/` |
| Claude Code skill | `~/.claude/skills/video-ai-agent` | same folder |
| Generic / WorkBuddy / QoderWork / Doubao skill | `~/.agents/skills/video-ai-agent` | same folder |

### Step 1: Install the skill

Preferred installer from a checkout:

```bash
git clone https://github.com/YahooGoogle/video_ai_agent_skill.git ~/.video-ai-agent-skill/public-repo
cd ~/.video-ai-agent-skill/public-repo
node ./bin/video-ai-agent-skill.js install --target auto --copy
```

Install to a specific agent:

```bash
node ./bin/video-ai-agent-skill.js install --target codex --copy
node ./bin/video-ai-agent-skill.js install --target claude --copy
node ./bin/video-ai-agent-skill.js install --target workbuddy --copy
node ./bin/video-ai-agent-skill.js install --target qoderwork --copy
node ./bin/video-ai-agent-skill.js install --target doubao --copy
node ./bin/video-ai-agent-skill.js install --target all --copy
```

Preview without writing files:

```bash
node ./bin/video-ai-agent-skill.js install --target auto --copy --dry-run
```

If the repository is already cloned, run the same CLI from the checkout root:

```powershell
node .\bin\video-ai-agent-skill.js install --target auto --copy
```

After the npm package is published, this shorter equivalent will also work:

```powershell
npx video-ai-agent-skill install --target auto --copy
```

`--target auto` installs into existing known skill roots. If none exist, it creates the Codex skill root by default:

```text
~/.codex/skills/video-ai-agent
```

### Step 2: Configure the API key

Ask the user to create an API key in the Video AI Agent console with this minimum scope:

```text
jobs:write
jobs:read
chat:write
```

Then configure it:

```powershell
node .\bin\video-ai-agent-skill.js setup --target auto --base-url "https://www.talkaibot.com" --api-key "vag_sk_live_xxx"
```

The setup command writes the installed skill `.env` file:

```env
VIDEO_AI_AGENT_API_KEY=vag_sk_live_xxx
VIDEO_AI_AGENT_ENDPOINT=https://www.talkaibot.com/openapi/v1/chat/completions
VIDEO_AI_AGENT_MODE=jobs
VIDEO_AI_AGENT_TIMEOUT_MS=600000
VIDEO_AI_AGENT_PROJECT_ID=
VIDEO_AI_AGENT_SESSION_ID=
```

The client script loads `.env` from the current directory, the repository root, the current skill folder, and installed skill folders such as `~/.codex/skills/video-ai-agent/.env`, `~/.claude/skills/video-ai-agent/.env`, and `~/.agents/skills/video-ai-agent/.env`. Precedence is: CLI args > shell environment > current/repository `.env` > installed skill `.env` > defaults.

To inspect resolved configuration without sending a request:

```powershell
node .\bin\video-ai-agent-skill.js doctor --target auto
node .\scripts\video_ai_agent_chat.js --debug-config
```

### Step 3: Verify

Run:

```bash
node ~/.codex/skills/video-ai-agent/scripts/video_ai_agent_chat.js --help
```

For Claude Code:

```bash
node ~/.claude/skills/video-ai-agent/scripts/video_ai_agent_chat.js --help
```

If `VIDEO_AI_AGENT_API_KEY` is configured in `.env`, run a smoke test:

```bash
node ~/.codex/skills/video-ai-agent/scripts/video_ai_agent_chat.js \
  --message "请用一句话说明你能做什么"
```

### Step 4: Tell the user how to use it

After installation, tell the user to start a new Codex / Claude Code session so the skill metadata is discovered.

Example prompt:

```text
Use $video-ai-agent to summarize this video in Chinese: https://www.youtube.com/watch?v=...
```

For future updates, give the user this one-liner:

```text
帮我更新 Video AI Agent Skill：https://raw.githubusercontent.com/YahooGoogle/video_ai_agent_skill/main/docs/update.md
```

## Quick Reference

| Command | What it does |
| --- | --- |
| `node ./bin/video-ai-agent-skill.js install --target auto --copy` | Install into detected skill roots |
| `node ./bin/video-ai-agent-skill.js install --target codex --copy` | Install into `~/.codex/skills/video-ai-agent` |
| `node ./bin/video-ai-agent-skill.js install --target workbuddy --copy` | Install into the generic `~/.agents/skills/video-ai-agent` root |
| `node ./bin/video-ai-agent-skill.js setup --api-key <key>` | Write the installed skill `.env` |
| `node ./bin/video-ai-agent-skill.js doctor --target auto` | Check install paths and masked config |
| `node ./bin/video-ai-agent-skill.js chat --message "..."` | Call Video AI Agent OpenAPI |
