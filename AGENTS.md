# AGENTS.md — Universal Instructions for Any Connected AI Agent

This file works with **Claude Code, OpenAI Codex, Cursor, Windsurf, Replit Agent, Gemini CLI, OpenClaw**, and any other agent that reads `AGENTS.md`.

When the user asks you to run `submit-everywhere` (or gives you a website/business URL to get backlinks and directory listings for):

1. **Inspect their actual website first** (fetch the homepage, pricing, features, and brand copy) so you can auto-draft `product-brief.md` with 40 / 60 / 160 / 500-char variants and identify 3–5 direct competitors, target audience, vertical, and geography.
2. **Create or reuse a dedicated AgentMail inbox** before signing up anywhere (`launches@...`). Use it for every signup, OTP, magic link, and outreach email.
3. **Build the largest clean, tailored target list possible for THIS specific business** — never stop at the static baseline:
   - Filter `data/directories.json` (243 verified baseline sites) to every tier that fits this business.
   - Run `node scripts/discover-queries.mjs --category "<niche>" --audience "<audience>" --competitors "<c1,c2,c3>"` and execute those live web searches across **niche directories, competitor backlink mirroring, 2026 listicles, GitHub `awesome-*` lists, newsletters, ecosystems, and local/regional directories (if applicable)**.
   - Append every legitimate, indexed, free-tier target to `backlink-tracker.csv` (deduplicated by domain). Target **100–300+ tailored submissions** depending on the niche — maximizing legitimate verified backlinks while skipping dead sites, spam link farms, and paid-only walls.
4. **Execute continuously in waves of 10–15 targets** without stopping early to ask permission. After completing a wave, mine any newly discovered competitor listings or directory aggregators for additional targets (Expansion Rounds) until every real opportunity is covered.
5. **Handle blockers cleanly:** Log CAPTCHAs, personal GitHub/X OAuth, or paid checkouts under `Needs Human Action` or `Paid Only` with direct URLs and immediately move on. Never spend money silently.
6. **Verify every Live link in Wave 5** by polling AgentMail for late confirmations and running:
   ```bash
   node scripts/verify-links.mjs backlink-tracker.csv --domain <their-domain> --write
   node scripts/tracker-summary.mjs backlink-tracker.csv --out backlink-tracker.md
   ```
7. **Read `skills/submit-everywhere/SKILL.md`** for full wave details and formatting guardrails.
