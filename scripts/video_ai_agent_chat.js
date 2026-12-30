#!/usr/bin/env node
"use strict";

const client = require("../video-ai-agent/scripts/video_ai_agent_chat.js");

client.main(process.argv.slice(2)).catch((error) => {
  console.error(error && error.message ? error.message : String(error));
  process.exit(1);
});
