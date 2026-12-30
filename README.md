# submit-everywhere

**The open-source autonomous backlink, directory & launch-sweep engine** — **1-command site analyzer & readiness audit**, **interactive HTML Mission Control dashboard**, **stateful MCP server** (Claude Code, Cursor, Codex, Replit Agent), **243 DNS-verified baseline targets + competitor backlink mirroring**, and a **Playwright + [AgentMail](https://agentmail.to) autonomous runner**. Zero mandatory runtime dependencies. MIT licensed.

<p align="center">
  <img src="./assets/mission-control-preview.svg" alt="submit-everywhere v2.0 CLI and HTML Mission Control Dashboard" width="100%" />
</p>

---

## Why `submit-everywhere` Instead of Agencies or Static Spreadsheets?

| | Manual Launch | Paid Submission Agencies ($199–$399) | **submit-everywhere (Free, MIT)** |
|---|---|---|---|
| **Time spent** | 15–25 hours of form grinding | Wait 1–2 weeks for a spreadsheet | **Runs in minutes**, wave by wave |
| **Targets tailored to your niche** | Hand-googled | Same generic 50-site list for everyone | **243 DNS-verified baseline + 40+ competitor-mirroring & niche queries** |
| **Email verification spam** | Floods your personal inbox | Opaque agency inbox you don't own | **Dedicated AgentMail inbox** auto-verifies OTPs & magic links |
| **Pre-launch GEO & SEO check** | None | None | **0–100 Launch & AI-Search Readiness Audit** (OG, JSON-LD, `/llms.txt`, AI bots) |
| **Proof links are actually live** | Manual checking | "Submitted" with zero HTML proof | **Real HTTP + HTML `<a>` anchor verifier** (`unqualified` vs `nofollow/ugc`) |
| **Crash-proof agent resume** | N/A | N/A | **Stateful MCP Server** + live offline **HTML Mission Control Dashboard** |

---

## 30-Second Quick Start

Requires **Node.js >= 18.18.0** (zero `npm install` needed for core CLI, MCP server, readiness audit, dashboard, and verifier):

### 1. Zero-Clone 1-Line Launch: Analyze, Audit & Generate GEO Fixes
```bash
npx -y github:Jeffhantouli/submit-everywhere init https://yourwebsite.com \
  --competitors "CompetitorA,CompetitorB,CompetitorC"
```

In ~10 seconds (zero API keys, zero `git clone`), this automatically:
1. Crawls your live site (`<title>`, meta/OG tags, H1/H2s, JSON-LD, `/robots.txt`, `/llms.txt`, `/sitemap.xml`).
2. Downloads your **logo & OG preview image** into `.submit-everywhere/assets/` ready for directory uploads.
3. Scores your **Launch & AI-Search Readiness (0–100)** and auto-generates ready-to-drop **`.submit-everywhere/fixes/llms.txt`**, **`schema.jsonld`**, and **`robots-ai-snippet.txt`**.
4. Auto-writes **`.submit-everywhere/product-brief.md`** with 40 / 60 / 160 / 500-char copy buckets and 3 angle variants.
5. Ranks all **243 DNS-verified baseline targets**, writes **40+ tailored competitor-mirroring & niche queries**, and renders **`.submit-everywhere/report.html`** (open it in any browser!).

### 2. Discover Live Niche Directories & Active GitHub `awesome-*` Lists
```bash
npx -y github:Jeffhantouli/submit-everywhere discover --live
```
Queries GitHub's public Search API (filtering out dead/archived repos) and live web search across your niche + competitor-mirroring queries, verifies DNS liveness, deduplicates by domain, and appends brand-new business-specific targets straight into `.submit-everywhere/backlink-tracker.csv`.

### 3. Run With Any AI Coding Agent (10-Tool Stateful MCP Server + Skill)
Install the Agent Skill across Claude Code, Cursor, Codex, and OpenClaw:
```bash
npx skills add Jeffhantouli/submit-everywhere
```

Or connect the **10-tool stateful MCP server** (zero `git clone`, crash-proof resume across context compactions) in `.cursor/mcp.json` or Claude Code:
```json
{
  "mcpServers": {
    "submit-everywhere": {
      "command": "npx",
      "args": ["-y", "github:Jeffhantouli/submit-everywhere", "mcp"]
    },
    "agentmail": {
      "command": "npx",
      "args": ["-y", "agentmail-mcp"],
      "env": { "AGENTMAIL_API_KEY": "YOUR_AGENTMAIL_API_KEY" }
    },
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@latest"]
    }
  }
}
```

Then tell your agent:
> *"Run submit-everywhere for https://yourwebsite.com — run live discovery, mirror our competitors' listings, maximize legitimate free links across waves, auto-verify via AgentMail, and verify every live HTML anchor."*

### 4. Or Run Headless With the Multi-Step Playwright + AgentMail Engine
```bash
# Preview the exact wave plan first (zero browser needed)
npx -y github:Jeffhantouli/submit-everywhere run --wave 1 --limit 15 --dry-run

# Execute live multi-step signup -> AgentMail verify -> submit (optional OPENAI_API_KEY for LLM field mapping)
npm install -D playwright && npx playwright install chromium
AGENTMAIL_API_KEY=your_key npx -y github:Jeffhantouli/submit-everywhere run --wave 1 --limit 15
```
Handles multi-step flows automatically: clicks "Submit / Sign up" CTAs, creates per-site credentials (stored locally with mode `0600` in gitignored `.submit-everywhere/credentials.json`), polls AgentMail for magic links & OTP codes, uploads downloaded assets, saves proof screenshots, and logs CAPTCHAs/paid/OAuth cleanly.

### 5. Wave 4 Newsletter Outreach, Reply Tracking & Live HTML Verification
```bash
# Preview a tailored 1-paragraph editor pitch (safe dry-run by default)
npx -y github:Jeffhantouli/submit-everywhere outreach --site "TLDR AI"

# Send via your AgentMail inbox & check human editor replies later
AGENTMAIL_API_KEY=your_key npx -y github:Jeffhantouli/submit-everywhere outreach --site "TLDR AI" --to tips@tldr.tech --send
AGENTMAIL_API_KEY=your_key npx -y github:Jeffhantouli/submit-everywhere outreach --check-replies

# Verify real HTTP status & HTML <a> anchors for every Live URL
npx -y github:Jeffhantouli/submit-everywhere verify
```

---

## Built-In Stateful MCP Tools (10 Tools)

| Tool | What It Does |
|---|---|
| `analyze_site` | Crawls URL, downloads brand assets, audits Readiness (0–100), generates GEO fixes (`llms.txt`, `schema.jsonld`), seeds ranked targets, builds `report.html`. |
| `discover_live_targets` | Queries GitHub Search API (active `awesome-*` repos) + live web search, verifies DNS, deduplicates, and appends new niche targets to CSV. |
| `get_campaign_status` | Live counts (verified live, unqualified dofollow, nofollow, pending, human action, paid, remaining). |
| `next_wave` | Returns the next batch of unsubmitted targets + pre-sized copy buckets & local asset paths for crash-proof resume. |
| `record_submission` | Atomically updates `backlink-tracker.csv`, `backlink-tracker.md`, and `report.html` after each site. |
| `generate_discovery_queries` | Generates 40+ tailored search dorks across 7 channels (vertical directories, competitor mirroring, listicles, GitHub awesome lists, newsletters, ecosystems, local). |
| `add_discovered_targets` | Deduplicates by domain and merges newly discovered niche targets into `backlink-tracker.csv`. |
| `draft_or_send_outreach` | Drafts tailored Wave 4 newsletter/listicle pitches, sends via AgentMail on explicit approval, or checks human editor replies. |
| `verify_backlinks` | Runs concurrent HTTP + HTML `<a>` anchor verification across all `Live` URLs and refreshes `report.html`. |
| `generate_dashboard` | Rebuilds the offline self-contained HTML Mission Control Dashboard (`report.html`). |

---

## What's Inside the 243 DNS-Verified Baseline Catalog

Every domain in [`data/directories.json`](./data/directories.json) is live-checked (`node bin/submit-everywhere.mjs check-dns`) across 14 tiers — and serves only as the **starting floor** before live tailored niche & competitor-mirroring discovery:

- **42** SaaS, Alternative & Review Platforms (AlternativeTo, SaaSHub, G2, Capterra, SourceForge, Slashdot, Crunchbase, F6S, TrustRadius...)
- **29** AI Tool Directories (TAAFT, Futurepedia, Toolify, FutureTools, TopAI.tools, Supertools, AIxploria, Dang.ai...)
- **29** High-DR Content & Profile Platforms (Dev.to, Hashnode, Substack, GitHub, GitLab, Hugging Face, SlideShare, Behance...)
- **21** Tech & Founder Newsletters (TLDR, TLDR AI, iOS Dev Weekly, React Native Newsletter, Ben's Bites, ByteByteGo, Dense Discovery...)
- **20** MCP, Agent & Plugin Registries (Official MCP Registry, Smithery, Glama, MCP.so, MCP Market, Cursor Marketplace, Claude Plugin Directory, skills.sh, llms.txt...)
- **18** Communities & Forums · **16** Flagship Launchpads · **15** Indie Launch Boards · **13** Press & Business Directories · **10** Active GitHub Awesome Lists · **10** Integration Marketplaces · **8** Design & Martech Showcases · **7** No-Code Directories · **5** Dev/OSS Indexes

---

## Repository Structure

```text
submit-everywhere/
├── bin/submit-everywhere.mjs         # Unified CLI (init, discover, next, run, verify, dashboard, mcp, check-dns)
├── src/
│   ├── site-analyzer.mjs             # Live site crawler, asset downloader, 0-100 readiness audit & scorer
│   ├── dashboard.mjs                 # Self-contained offline HTML Mission Control dashboard generator
│   ├── mcp-server.mjs                # Zero-dependency JSON-RPC 2.0 stdio MCP server (8 stateful tools)
│   ├── agentmail.mjs                 # AgentMail REST v0 client + OTP / magic-link extractor
│   └── runner.mjs                    # Autonomous Playwright + AgentMail + optional LLM form runner
├── skills/submit-everywhere/SKILL.md # Installable Agent Skill
├── AGENTS.md                         # Universal instructions for Codex, Cursor, Claude Code, Replit, OpenClaw
├── PROMPT.md                         # Zero-setup copy-paste prompt
├── data/directories.json             # 243 DNS-verified baseline targets across 14 tiers
├── scripts/                          # Standalone zero-dependency verifier, summary, discovery & DNS scripts
├── templates/                        # Product brief & CSV/Markdown tracker templates
├── examples/                         # Claude Code, Cursor MCP & Replit Agent setup guides
└── tests/                            # Automated Node.js test suite (`npm test`)
```

---

## Guardrails Built In

- **No silent spend:** Paid-only directories are logged under `Paid Only` with price for founder review — never checked out automatically.
- **No spam link farms:** Targets real, indexed sites and verifies live HTML anchors instead of dumping links onto dead farms.
- **No stalling:** CAPTCHAs and personal OAuth walls are logged under `Needs Quick Human Action` with 1-click links in `report.html` so execution never stalls.
- **No leaked personal inbox:** Every signup, OTP, and outreach email routes through a dedicated AgentMail inbox.

---

## Contributing & Testing

```bash
npm test
node bin/submit-everywhere.mjs check-dns
```

PRs adding real, live-verified niche directories, awesome lists, or runner adapters are very welcome — see [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## License

MIT — see [`LICENSE`](./LICENSE).
