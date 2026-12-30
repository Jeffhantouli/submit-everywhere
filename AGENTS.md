# AGENTS.md — Universal Instructions for Any Connected AI Agent

This repository works with **Claude Code, OpenAI Codex, Cursor, Windsurf, Replit Agent, Gemini CLI, and OpenClaw** — either via the **built-in stateful MCP server** (`node bin/submit-everywhere.mjs mcp`) or directly via CLI.

When the user asks you to run `submit-everywhere` for their website:

1. **Initialize & Audit First (`analyze_site` MCP tool or `node bin/submit-everywhere.mjs init <url>`):**
   - Crawls their live website, downloads logo/OG images into `.submit-everywhere/assets/`, scores Launch & AI-Search Readiness (0–100), auto-drafts length-matched `product-brief.md` (40/60/160/500 chars), ranks the 243 baseline directories for their exact business, and builds `.submit-everywhere/report.html`.
   - Call out any failing readiness checks (e.g., missing `/llms.txt`, missing `og:image`, blocked AI crawlers) right away.
2. **Create or Reuse a Dedicated AgentMail Inbox (`launches@...`)** before signing up on any site.
3. **Maximize Tailored Niche Targets (Never Stop at the Baseline):**
   - Use `generate_discovery_queries` (or `submit-everywhere discover`) and execute live web searches across **7 channels**: industry directories, competitor backlink mirroring, 2026 listicles, GitHub `awesome-*` lists, newsletters, communities/ecosystems, and local/regional directories.
   - Deduplicate and merge every legitimate target via `add_discovered_targets`.
4. **Execute Crash-Proof Waves (`next_wave` → Submit → `record_submission`):**
   - Pull batches of 10–15 targets via `next_wave`, submit via browser + AgentMail (auto-verifying OTPs and magic links), and persist every single outcome via `record_submission`.
   - Log CAPTCHAs, personal OAuth, or paid checkouts cleanly as `Needs Human Action` or `Paid Only` with direct URLs and keep moving without stalling.
   - Run **Expansion Rounds** whenever you spot new competitor listings or directory aggregators.
5. **Verify Live HTML Backlinks & Refresh Mission Control (`verify_backlinks`):**
   - Poll AgentMail for late confirmations, run `verify_backlinks` (real HTTP + `<a>` anchor + `rel` inspection), and deliver the updated `.submit-everywhere/report.html` dashboard and summary.
