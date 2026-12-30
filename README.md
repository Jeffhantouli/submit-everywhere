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

### 1. Analyze Your Site, Audit Readiness & Open Mission Control
```bash
git clone https://github.com/Jeffhantouli/submit-everywhere.git
cd submit-everywhere

node bin/submit-everywhere.mjs init https://yourwebsite.com \
  --competitors "CompetitorA,CompetitorB,CompetitorC"
```

In ~10 seconds, this automatically:
1. Crawls your live site (`<title>`, meta/OG tags, H1/H2s, JSON-LD, `/robots.txt`, `/llms.txt`, `/sitemap.xml`).
2. Downloads your **logo & OG preview image** into `.submit-everywhere/assets/` ready for uploads.
3. Scores your **Launch & AI-Search Readiness (0–100)** so you fix missing OG cards, `/llms.txt`, or blocked AI crawlers *before* submitting.
4. Auto-writes **`.submit-everywhere/product-brief.md`** with pre-sized 40 / 60 / 160 / 500-char copy buckets and 3 angle variants.
5. Classifies your business, ranks all **243 DNS-verified baseline targets**, writes **40+ tailored competitor-mirroring & niche queries**, and renders **`.submit-everywhere/report.html`** (open it in any browser!).

### 2. Run With Your Favorite AI Coding Agent (MCP Server + Skill)
Install the Agent Skill across Claude Code, Cursor, Codex, and OpenClaw:
```bash
npx skills add Jeffhantouli/submit-everywhere
```

Or connect the **stateful MCP server** (so your agent never loses state across context compactions) — add to `.cursor/mcp.json` or Claude Code MCP config:
```json
{
  "mcpServers": {
    "submit-everywhere": {
      "command": "node",
      "args": ["/path/to/submit-everywhere/bin/submit-everywhere.mjs", "mcp"]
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
> *"Run submit-everywhere for https://yourwebsite.com — mirror our top competitors' listings, maximize legitimate free links across waves, auto-verify via AgentMail, and verify every live HTML anchor."*

### 3. Or Run Headless With the Built-In Playwright + AgentMail Runner
```bash
# Preview the exact wave plan first (zero browser needed)
node bin/submit-everywhere.mjs run --wave 1 --limit 15 --dry-run

# Execute live with Playwright + AgentMail (optional OPENAI_API_KEY for LLM field mapping)
npm install -D playwright && npx playwright install chromium
AGENTMAIL_API_KEY=your_key node bin/submit-everywhere.mjs run --wave 1 --limit 15
```
Every submission saves a confirmation proof screenshot in `.submit-everywhere/proof/`, polls AgentMail automatically for verification links/OTPs, logs CAPTCHAs/paid/OAuth cleanly as `Needs Human Action` / `Paid Only`, and refreshes `report.html`.

### 4. Verify Real HTML Backlinks Anytime
```bash
node bin/submit-everywhere.mjs verify
```
Fetches every `Live` URL, parses actual HTML `<a href>` tags pointing to your domain, records exact `rel` tokens (`unqualified`, `nofollow`, `ugc`, `sponsored`, `missing`, `unreachable`), and updates `report.html` + `backlink-tracker.md`.

---

## Built-In Stateful MCP Tools (8 Tools)

| Tool | What It Does |
|---|---|
| `analyze_site` | Crawls URL, downloads brand assets, audits Launch/GEO Readiness (0–100), seeds ranked targets, generates `report.html`. |
| `get_campaign_status` | Live counts (verified live, unqualified dofollow, nofollow, pending, human action, paid, remaining). |
| `next_wave` | Returns the next batch of unsubmitted targets + pre-sized copy buckets & local asset paths for crash-proof resume. |
| `record_submission` | Atomically updates `backlink-tracker.csv`, `backlink-tracker.md`, and `report.html` after each site. |
| `generate_discovery_queries` | Generates 40+ tailored search dorks across 7 channels (vertical directories, competitor mirroring, listicles, GitHub awesome lists, newsletters, ecosystems, local). |
| `add_discovered_targets` | Deduplicates by domain and merges newly discovered niche targets into `backlink-tracker.csv`. |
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
