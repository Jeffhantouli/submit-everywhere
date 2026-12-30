# submit-everywhere

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-jeffhantouli-submit-everywhere-adc9c3ef/badge.svg)](https://www.tensorblock.co/mcp/servers/github-jeffhantouli-submit-everywhere-adc9c3ef)

<p align="center">
  <img src="./assets/hero.png" alt="submit-everywhere — One URL in. Verified backlinks out." width="100%" />
</p>

Give your AI agent your website URL. It finds directories, GitHub awesome lists, and newsletters that fit your product, creates a dedicated [AgentMail](https://agentmail.to) inbox, submits your site in batches, clicks the verification emails, and checks which backlinks actually went live.

Works with **Claude Code, Cursor, Codex, Replit Agent, OpenClaw**, or straight from your terminal. Zero mandatory dependencies. MIT licensed.

---

## What It Actually Does

1. **Reads your website first** — Visits your URL, downloads your logo and preview image, writes short and long descriptions for directory forms, and checks whether your site is missing basics directories and AI search engines look for (`og:image`, favicon, JSON-LD, `/llms.txt`, `robots.txt`). If any are missing, it generates ready-to-use files in `.submit-everywhere/fixes/`.
2. **Builds a target list for your exact business** — Starts from **243 live-checked directories, review sites, MCP/plugin registries, awesome lists, and newsletters**, filters out categories that do not fit your product, then runs live GitHub and web searches to find niche directories and sites where your competitors are already listed.
3. **Submits in waves using AgentMail** — Creates a dedicated AgentMail inbox (`launches@...`) so your personal email stays clean. Submits site by site, automatically clicks verification links and enters OTP codes from AgentMail. Whenever a site hits a CAPTCHA, paid checkout, or personal GitHub/X login, it logs the direct link under **Needs Manual Action** (or **Paid Only**) and moves on.
4. **Verifies which links are real** — Fetches every `Live` URL, checks the actual HTML `<a href>` tag pointing to your domain, records whether it is unqualified (`dofollow`) or `nofollow`/`ugc`, and saves a local searchable `report.html` and `backlink-tracker.csv`.

---

## Quick Start

Requires **Node.js 18.18+**. No `git clone` or `npm install` needed.

### Option A: Use with Claude Code, Cursor, Codex, or OpenClaw (Recommended)

Install the skill:
```bash
npx skills add Jeffhantouli/submit-everywhere
```

Add the MCP servers to `.cursor/mcp.json` or your Claude Code MCP config so your agent keeps tracker state across long runs:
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

Then ask your agent:
> Run submit-everywhere for https://yourwebsite.com. Find directories where our competitors are listed, submit to free sites in waves using AgentMail, and verify every live link.

### Option B: Run From Your Terminal

```bash
# 1. Analyze your site, check readiness, seed matching directories, and build report.html
npx -y github:Jeffhantouli/submit-everywhere init https://yourwebsite.com \
  --competitors "CompetitorA,CompetitorB"

# 2. Find extra live GitHub awesome lists and niche directories for your category
npx -y github:Jeffhantouli/submit-everywhere discover --live

# 3. Preview the first wave before opening a browser
npx -y github:Jeffhantouli/submit-everywhere run --wave 1 --limit 15 --dry-run

# 4. Run the Playwright + AgentMail browser submitter (optional)
npm install -D playwright && npx playwright install chromium
AGENTMAIL_API_KEY=your_key npx -y github:Jeffhantouli/submit-everywhere run --wave 1 --limit 15

# 5. Check every Live URL's real HTML <a> link and refresh report.html
npx -y github:Jeffhantouli/submit-everywhere verify
```

### Option C: Copy-Paste Prompt (No Setup)

Open [`PROMPT.md`](./PROMPT.md), paste your website URL at the top, and run it in any agent that has a browser and AgentMail connected.

---

## Commands

| Command | What it does |
|---|---|
| `init <url>` | Crawls your site, downloads logo/OG image, audits SEO/GEO basics, generates `fixes/` (`llms.txt`, `schema.jsonld`), seeds matched directories, and writes `report.html`. |
| `discover [--live]` | Prints 40+ tailored search queries, or with `--live` searches GitHub and the web and appends new live domains directly into `backlink-tracker.csv`. |
| `next [--wave 1] [--batch 10]` | Lists the next unsubmitted targets from your tracker. |
| `run [--wave 1] [--limit 10] [--dry-run]` | Runs the multi-step Playwright + AgentMail browser runner (navigates signup/submit links, saves per-site credentials locally in gitignored `credentials.json`, verifies AgentMail links/OTPs, saves screenshots). |
| `outreach --site "<Name>" [--to email] [--send] [--check-replies]` | Drafts a short newsletter/listicle pitch (preview by default, sends via AgentMail only with `--send`, or checks human replies with `--check-replies`). |
| `verify [--domain yoursite.com]` | Fetches every `Live` URL, inspects the actual HTML `<a>` anchor and `rel` attribute, and updates `backlink-tracker.csv` and `report.html`. |
| `dashboard` | Rebuilds the local offline `report.html` from `backlink-tracker.csv`. |
| `mcp` | Starts the stdio MCP server (10 tools) for Claude Code, Cursor, Codex, and Replit Agent. |
| `check-dns` | Checks that all 243 baseline domains in `data/directories.json` still resolve. |

---

## MCP Tools

When connected via `mcp`, your agent gets 10 stateful tools:

- `analyze_site` — Crawl URL, audit readiness, generate `fixes/`, seed tracker, build `report.html`.
- `discover_live_targets` — Search GitHub active awesome lists and web directories, verify DNS, append unique targets.
- `generate_discovery_queries` — Build 40+ niche and competitor-mirroring search queries.
- `add_discovered_targets` — Deduplicate and append new targets into `backlink-tracker.csv`.
- `next_wave` — Pull the next unsubmitted batch plus copy buckets and local image paths.
- `record_submission` — Save each target's status (`Live`, `Pending Review`, `Outreach Sent`, `Needs Human Action`, `Paid Only`) and refresh `report.html`.
- `draft_or_send_outreach` — Draft or send newsletter/blog pitches via AgentMail and check editor replies.
- `verify_backlinks` — Verify real HTTP status and HTML `<a>` links across all `Live` URLs.
- `get_campaign_status` — Return current counts across all statuses.
- `generate_dashboard` — Rebuild `report.html` and `backlink-tracker.md`.

---

## Guardrails

- **Never spends money:** Paid directories are logged under `Paid Only` with their price for you to review later.
- **Never gets stuck:** CAPTCHAs and personal OAuth logins go into `Needs Human Action` with the direct link so the run continues.
- **No fake "Live" links:** A listing is only verified once `verify` confirms an actual `<a href>` to your domain in the page HTML.
- **Credentials stay local:** If the browser runner creates directory accounts, credentials are written with `0600` permissions inside a gitignored `.submit-everywhere/credentials.json`.

---

## What's in the Baseline List (243 Live-Checked Targets)

`data/directories.json` gives every campaign a clean starting floor before live niche discovery:

- 42 SaaS, alternative, and review sites (AlternativeTo, SaaSHub, G2, Capterra, SourceForge, Crunchbase, F6S, TrustRadius)
- 29 AI tool directories (There's An AI For That, Futurepedia, Toolify, FutureTools, TopAI.tools, AIxploria)
- 29 high-authority profile and content sites (Dev.to, Hashnode, Substack, GitHub, GitLab, Hugging Face, SlideShare)
- 21 tech and founder newsletters (TLDR, TLDR AI, iOS Dev Weekly, React Native Newsletter, Ben's Bites, ByteByteGo)
- 20 MCP, agent, and plugin registries (Official MCP Registry, Smithery, Glama, MCP.so, MCP Market, Cursor Marketplace, Claude Plugin Directory, skills.sh, llms.txt directories)
- 18 communities, 16 flagship launchpads, 15 indie launch boards, 13 press/business directories, 10 active GitHub awesome lists, 10 integration marketplaces, 8 design/martech galleries, 7 no-code directories, and 5 developer indexes.

---

## Development & Tests

```bash
npm test
node bin/submit-everywhere.mjs check-dns
```

Contributions adding live, real niche directories or runner improvements are welcome — see [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## License

MIT — see [`LICENSE`](./LICENSE).
