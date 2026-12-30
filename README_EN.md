# Video AI Agent Skill

Give Codex, Claude Code, and other coding agents online video understanding in one step.

Video AI Agent Skill is a lightweight folder-based skill. It does not download, crack, or clean up video sites locally. Instead, it sends the full video understanding request to Video AI Agent OpenAPI, where the online service handles video parsing, subtitle/transcript extraction, cleanup, summarization, and Q&A.

## Highlights

- **Online video intelligence**: Send Bilibili, YouTube, Douyin, TikTok, and direct media URLs to Codex / Claude Code and get summaries, key claims, Q&A, and comparisons through one interface.
- **Local audio upload**: Upload MP3/M4A/WAV and related audio files, receive a resource ID, transcribe exact time ranges with backend Whisper, and write articles or notes from the transcript.
- **Zero local heavy dependencies**: No local GPU, Whisper, ffmpeg, yt-dlp, site scrapers, or cookie handling required.
- **Agent-friendly**: The skill ships with `SKILL.md`, dependency-free Node/Python compatible clients, and short docs that agents can understand directly.
- **More reliable online parsing**: Video downloading, transcription, and cleanup happen on the service side instead of fighting platform quirks locally.
- **Lower model cost**: No need to spend expensive GPT / Opus calls locally just to clean long subtitles.
- **USD 10 free credit**: New workspaces receive a free credit for initial testing.

## Supported Platforms

This README only lists stable support. Exact availability depends on what the online API returns.

| Platform | Supported Content | Example |
| --- | --- | --- |
| Bilibili / B站 | BV IDs, Bilibili video URLs, common short links | `https://www.bilibili.com/video/BV...` |
| YouTube | Normal videos, short links, Shorts | `https://www.youtube.com/watch?v=...` |
| Douyin / 抖音 | Douyin video URLs | `https://www.douyin.com/video/...` |
| TikTok | TikTok video URLs | `https://www.tiktok.com/@user/video/...` |
| Direct media URL | Directly accessible video, audio, or media files | `https://example.com/video.mp4` |

Possible failures include private videos, deleted videos, login walls, region restrictions, anti-bot blocks, and videos with no subtitles that the service cannot download or transcribe.

## Quick Start

### 1. One-line install

Copy this to your Codex, Claude Code, WorkBuddy, QoderWork, Doubao, or another coding agent:

```text
Install and configure Video AI Agent Skill. Run:
test -d ~/.video-ai-agent-skill/public-repo/.git || git clone https://github.com/YahooGoogle/video_ai_agent_skill.git ~/.video-ai-agent-skill/public-repo
cd ~/.video-ai-agent-skill/public-repo && git pull --ff-only
node ./bin/video-ai-agent-skill.js install --target auto --copy
Then run:
node ./bin/video-ai-agent-skill.js setup --base-url 'https://www.talkaibot.com' --api-key '<API_KEY>'
Read video-ai-agent/SKILL.md and give me five example prompts.
```

For preview-only installation:

```text
Preview Video AI Agent Skill installation without writing files:
node ./bin/video-ai-agent-skill.js install --target auto --copy --dry-run
```

For future updates:

```text
Update Video AI Agent Skill: https://raw.githubusercontent.com/YahooGoogle/video_ai_agent_skill/main/docs/update.md
```

### 2. Get an API key

Create a Video AI Agent API key in the workspace console with these recommended scopes:

```text
jobs:write
jobs:read
chat:write
```

The key is shown only once. Store it locally and do not commit it to Git.

New users receive **USD 10 free credit** for initial testing. Usage and remaining balance are shown in the console.

### 3. Install the skill

Install from a checkout:

```powershell
git clone https://github.com/YahooGoogle/video_ai_agent_skill.git ~/.video-ai-agent-skill/public-repo
cd ~/.video-ai-agent-skill/public-repo
node ./bin/video-ai-agent-skill.js install --target auto --copy
```

`--target auto` installs to existing common skill roots. If none are found, it defaults to Codex:

```text
%USERPROFILE%\.codex\skills\video-ai-agent
```

Other targets:

```powershell
node ./bin/video-ai-agent-skill.js install --target codex --copy
node ./bin/video-ai-agent-skill.js install --target claude --copy
node ./bin/video-ai-agent-skill.js install --target workbuddy --copy
node ./bin/video-ai-agent-skill.js install --target qoderwork --copy
node ./bin/video-ai-agent-skill.js install --target doubao --copy
node ./bin/video-ai-agent-skill.js install --target all --copy
node ./bin/video-ai-agent-skill.js install --target auto --copy --dry-run
```

### 4. Configure `.env`

Recommended: let the setup command write `.env` so you do not need to edit files manually:

```powershell
node ./bin/video-ai-agent-skill.js setup --target auto --base-url "https://www.talkaibot.com" --api-key "vag_sk_live_xxx"
```

Example `.env`:

```text
VIDEO_AI_AGENT_API_KEY=vag_sk_live_xxx
VIDEO_AI_AGENT_ENDPOINT=https://www.talkaibot.com/openapi/v1/chat/completions
VIDEO_AI_AGENT_TIMEOUT_MS=600000
VIDEO_AI_AGENT_PROJECT_ID=
VIDEO_AI_AGENT_SESSION_ID=
```

The client loads `.env` from the current directory, the repository root, the current skill folder, and installed skill folders such as `~/.codex/skills/video-ai-agent/.env`, `~/.claude/skills/video-ai-agent/.env`, and `~/.agents/skills/video-ai-agent/.env`. Priority is: CLI arguments > shell environment > current/repository `.env` > installed skill `.env` > defaults.

To inspect resolved configuration without sending a request:

```powershell
node ./bin/video-ai-agent-skill.js doctor --target auto
node .\scripts\video_ai_agent_chat.js --debug-config
```

You can still set temporary environment variables:

```powershell
$env:VIDEO_AI_AGENT_API_KEY = "vag_sk_live_xxx"
```

### 5. Verify

From the repository root:

```powershell
node .\bin\video-ai-agent-skill.js chat --message "Please summarize this video in Chinese: https://www.bilibili.com/video/BV..."
```

Upload a local audio file and transcribe a time range:

```powershell
node .\scripts\video_ai_agent_chat.js `
  --audio-file "C:\media\lesson.m4a" `
  --message "Transcribe 2:20 to 2:40 and return a cleaned spoken script."
```

Write an article grounded in uploaded audio:

```powershell
node .\scripts\video_ai_agent_chat.js `
  --audio-file "C:\media\interview.mp3" `
  --write-from-audio
```

Or use the skill directly:

```text
Use $video-ai-agent to summarize this video in Chinese: https://www.youtube.com/watch?v=...
```

Start a new Codex / Claude Code session after installation so the agent sees the new skill metadata.

## Update Flow

Use the update guide:

```text
Update Video AI Agent Skill: https://raw.githubusercontent.com/YahooGoogle/video_ai_agent_skill/main/docs/update.md
```

Run the update command from a repository checkout. The updater runs `git pull --ff-only`, then resyncs the `video-ai-agent` skill folder and preserves installed `.env` files, so your API key does not need to be re-entered.

## Why Online Parsing Helps

### No proxy needed

Your local agent does not need to directly fight video sites. The request goes to Video AI Agent OpenAPI, and the backend handles site access, downloads, subtitles, and transcription.

### No GPU needed

No local Whisper, VLM, or multimodal model is required. The default path only needs Node.js/npx; the Python client remains as a compatibility fallback.

### Faster network path

Video parsing often gets stuck on downloads, region restrictions, or slow transcription. The service-side pipeline avoids local download failures and repeated setup.

### No expensive local cleanup model

Many workflows download subtitles and then spend GPT / Opus calls cleaning them. This skill sends the job straight to Video AI Agent and gets cleaned summaries and Q&A back.

### Lighter agent workflow

The agent only needs to pass the full user intent and video URLs in `messageContent`. The backend chooses the right parsing path.

## FAQ

### How is this different from yt-dlp or local Whisper?

yt-dlp and Whisper are local toolchains that you must maintain yourself. Video AI Agent Skill is an OpenAPI client that pushes the work to the online service.

### How is this different from Agent-Reach?

Agent-Reach is an internet capability router and installer. Video AI Agent Skill focuses on video understanding and wraps it into one online service call.

### Do I need an API key?

Yes. The API uses workspace API key auth. Jobs require `jobs:write` and `jobs:read`. Sync chat and audio attachments require `chat:write`. The recommended place to store it is the installed skill `.env` file.

### Is there a free credit?

Yes. New workspaces get USD 10 free credit for testing. It is not unlimited free usage.

### Do I need a proxy?

Usually no. You only need network access to the Video AI Agent endpoint.

### Do I need a GPU?

No. Video transcription and understanding happen on the service side.

### Why do some videos fail?

Common causes include private videos, deleted videos, region restrictions, login walls, anti-bot blocks, and videos without usable subtitles/transcripts.

### Can I continue a conversation?

Yes. Use `VIDEO_AI_AGENT_SESSION_ID` or `--session-id`.

### How do I update the skill?

Copy the update one-liner to your agent or use the local update script. The update keeps the installed `.env` file and can bootstrap the cached source checkout automatically.

### Can I put the API key directly on the command line?

You can, but it is not recommended. The `.env` file or a local secrets manager is better.

## License

MIT
