# Video AI Agent Skill Update Guide

## For Humans

Copy this to your agent:

```text
Update Video AI Agent Skill by running:
If ~/.video-ai-agent-skill/public-repo is missing, clone https://github.com/YahooGoogle/video_ai_agent_skill.git there first.
cd ~/.video-ai-agent-skill/public-repo
git pull --ff-only
node ./bin/video-ai-agent-skill.js install --target auto --copy
Then run node ./bin/video-ai-agent-skill.js doctor --target auto and report the installed paths.
```

The update flow preserves the installed `.env` file, so your API key does not need to be entered again.

## Recommended update flow

Preview the update:

```powershell
node .\bin\video-ai-agent-skill.js install --target auto --copy --dry-run
```

Apply the update:

```powershell
node .\bin\video-ai-agent-skill.js install --target auto --copy
```

Update every known skill root:

```powershell
node .\bin\video-ai-agent-skill.js install --target all --copy
```

## Fixing older installations

Run `node ./bin/video-ai-agent-skill.js doctor --target auto`. If the endpoint contains `/openapi/v1/chat/completions` twice, edit only VIDEO_AI_AGENT_ENDPOINT in the installed .env file to read `https://www.talkaibot.com/openapi/v1/chat/completions`. Keep the existing key private.

## Notes

- `.env` files are preserved during resync.
- `--target auto` updates any detected Codex / Claude Code / `.agents` / OpenClaw skill roots, or creates the Codex root when none exist.
- WorkBuddy, QoderWork, and Doubao use the generic `.agents` skill root in this release.
- Start a new Codex / Claude Code session after the update if the running session does not pick up the new skill metadata.
