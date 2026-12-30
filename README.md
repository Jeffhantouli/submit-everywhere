# submit-everywhere

**Autonomous, business-tailored backlink & directory launch-sweep Agent Skill** powered by **Browser automation + [AgentMail](https://agentmail.to)**. Works with **Claude Code, OpenAI Codex, Cursor, Windsurf, Replit Agent, Gemini CLI, and OpenClaw**.

Every launch stalls on the same 15+ hours of repetitive form filling — and generic static directory spreadsheets miss the niche directories, competitor-listed platforms, and vertical newsletters that actually matter for *your* specific business.

**submit-everywhere** fixes both:
1. **Reads your actual website first** and runs a **7-channel live discovery & competitor backlink-mirroring sweep** (`scripts/discover-queries.mjs`) on top of **243 DNS-verified baseline targets**, curating as many legitimate, business-specific backlinks as it can find.
2. **Creates a dedicated AgentMail inbox** and executes continuous autonomous waves (auto-verifying OTPs and magic links, logging CAPTCHAs/paid/OAuth cleanly for human handoff, and running iterative expansion rounds).
3. **Proves every live backlink** with a zero-dependency Node.js HTML anchor verifier (`scripts/verify-links.mjs`) so your agent can never hallucinate a live link.

```mermaid
flowchart LR
    A[Your Website URL] --> B[Auto-Read Site &<br/>Generate 40+ Niche +<br/>Competitor Queries]
    B --> C[243 Baseline Targets +<br/>Live Tailored Queue]
    C --> D[Step 0: Dedicated<br/>AgentMail Inbox]
    D --> E[Continuous Waves +<br/>Expansion Rounds]
    E -->|Auto-verify OTPs & magic links| D
    E -->|CAPTCHA / Paid / OAuth| F[Needs Quick Human Action]
    E --> G[Wave 5: scripts/verify-links.mjs<br/>Real HTTP + Anchor Check]
    G --> H[Verified backlink-tracker.md & .csv]
```

---

## Quick Start

### Option 1: Install as an Agent Skill (Claude Code, Cursor, Codex, OpenClaw)
```bash
npx skills add Jeffhantouli/submit-everywhere
```

Or add as a Claude Code plugin marketplace:
```bash
/plugin marketplace add Jeffhantouli/submit-everywhere
```

### Option 2: Zero-Setup Copy-Paste (Replit Agent or Any Browser + AgentMail Chat)
1. Open [`PROMPT.md`](./PROMPT.md).
2. Fill in the **PRODUCT BRIEF** block at the top.
3. Paste into an agent session with Browser + AgentMail access.

### Option 3: Clone & Use the Local Tracker + Link Verifier
```bash
git clone https://github.com/Jeffhantouli/submit-everywhere.git
cd submit-everywhere
cp templates/product-brief.md product-brief.md
cp templates/backlink-tracker.csv backlink-tracker.csv
```

See [`examples/`](./examples/) for wiring **AgentMail MCP** + browser tools in Claude Code, Cursor, or Replit Agent.

---

## How the 5 Waves Work

| Wave | Target Bucket | What the Agent Does |
| :--- | :--- | :--- |
| **Step 0** | **Dedicated AgentMail Inbox** | Creates a campaign inbox (`launches@...`) so every signup, OTP, and confirmation link verifies automatically without touching your personal email. |
| **Wave 1** | **Fast Free Startup & AI Directories** | Submits to free high-DR launchpads and AI aggregators, varying copy length cleanly per form. |
| **Wave 2** | **Alternatives & Review Platforms** | Builds full profiles on AlternativeTo, SaaSHub, G2, SourceForge, Crunchbase, F6S, and niche category catalogs. |
| **Wave 3** | **MCP Registries & `awesome-*` Lists** | Checks each repo's `CONTRIBUTING.md` and recent merge activity before preparing rule-compliant entries. |
| **Wave 4** | **Niche Newsletters & Roundups** | Finds relevant newsletter editors/forms and sends concise, personalized 1-paragraph pitches from AgentMail. |
| **Wave 5** | **Inbox Sweep & HTML Link Verification** | Completes late confirmation emails, then runs `scripts/verify-links.mjs` to inspect actual `<a>` tags and `rel` attributes on every `Live` URL. |

---

## Built-In Zero-Dependency CLI Tools

Everything runs on built-in Node 18+ APIs (zero `npm install` needed):

```bash
# Generate 40+ tailored niche & competitor-mirroring search queries for your exact business
node scripts/discover-queries.mjs \
  --category "mobile app marketing" \
  --audience "iOS and Android founders" \
  --competitors "AppTweak,SensorTower,Astro"

# Seed backlink-tracker.csv with all 243 baseline targets (or filter by --tier / --wave / --free-only)
node scripts/check-directories.mjs --seed-csv backlink-tracker.csv
node scripts/check-directories.mjs --tier mcp-agent --seed-csv mcp-tracker.csv

# Verify all 243 baseline domains still resolve live via DNS
node scripts/check-directories.mjs --check-dns

# Verify every Live URL in your tracker actually links to your domain
node scripts/verify-links.mjs backlink-tracker.csv --domain yourproduct.com --write

# Print a clean Markdown report + Needs Human Action checklist
node scripts/tracker-summary.mjs backlink-tracker.csv
```

For each `Live` row, `verify-links.mjs` fetches the page (following redirects), inspects every `<a href="...">` pointing to your domain, and classifies the real link status:
- `unqualified` — live `<a href>` link to your domain with no `nofollow`/`ugc`/`sponsored` token
- `nofollow` / `ugc` / `sponsored` — live `<a href>` link with exact observed `rel` tokens
- `missing` — page loaded (200), but no `<a href>` to your domain was found in the HTML (e.g., pending moderation or JS-rendered)
- `unreachable` — non-200 HTTP status or network error

---

## What's Inside

- [`AGENTS.md`](./AGENTS.md) — Universal agent instructions read natively by Codex, Cursor, Windsurf, Replit Agent, OpenClaw, and Claude Code
- [`skills/submit-everywhere/SKILL.md`](./skills/submit-everywhere/SKILL.md) — Installable Agent Skill (`npx skills add Jeffhantouli/submit-everywhere`)
- [`PROMPT.md`](./PROMPT.md) — Standalone copy-paste prompt (just paste your Website URL and let the agent discover + submit)
- [`scripts/discover-queries.mjs`](./scripts/discover-queries.mjs) — Generates 40+ tailored vertical, competitor-mirroring, resource-page, newsletter, and local search queries for any business + deduplicates discoveries into CSV
- [`data/directories.json`](./data/directories.json) — **243 DNS-verified targets across 14 tiers** (42 SaaS & review sites, 29 AI directories, 29 high-DR content/profile platforms, 21 newsletters, 20 MCP & agent registries, 18 communities, 16 flagship launchpads, 15 indie launch boards, 13 press/blog directories, 10 active GitHub awesome lists, 10 integration marketplaces, 8 design/martech showcases, 7 no-code directories, 5 dev/OSS indexes)
- [`scripts/check-directories.mjs`](./scripts/check-directories.mjs) — Filter by wave/tier/pricing, seed CSV trackers, or live-check DNS across all 243 targets
- [`templates/product-brief.md`](./templates/product-brief.md) — Fill-once product brief with 40 / 60 / 160 / 500-character copy buckets + 3 audience angle variants
- [`templates/backlink-tracker.csv`](./templates/backlink-tracker.csv) & [`templates/backlink-tracker.md`](./templates/backlink-tracker.md) — Persistent wave-by-wave submission tracker
- [`scripts/verify-links.mjs`](./scripts/verify-links.mjs) — Zero-dependency HTTP + HTML anchor backlink verifier
- [`scripts/tracker-summary.mjs`](./scripts/tracker-summary.mjs) — Markdown report & human-handoff checklist generator
- [`examples/`](./examples/) — Setup guides for Claude Code, Cursor, and Replit Agent

---

## Safety & Anti-Spam Guardrails

- **No silent spending:** Paid directories and paid fast-tracks are logged under `Paid Only` for human review — never checked out automatically.
- **No stalled runs:** CAPTCHAs, bot checks, and personal GitHub/X OAuth walls are logged under `Needs Human Action` with direct URLs so the agent keeps moving.
- **No link farms or duplicate spam:** Targets real indexed directories and varies positioning per directory type (outcome-led, alternative-framed, technical, or AI-native).

---

## Running Tests

```bash
npm test
```

## License

MIT — built by [Jeff Hantouli](https://github.com/Jeffhantouli) (originally built while launching [Traqt](https://traqt.net) & [TraqtMCP](https://github.com/traqt/TraqtMCP)).
