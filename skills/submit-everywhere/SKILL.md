---
name: submit-everywhere
description: Run a structured 5-wave backlink, directory, awesome-list, and newsletter distribution sweep for any product using a dedicated AgentMail inbox for email verification, browser form filling, clean human-handoff for CAPTCHAs/paid/OAuth, and real HTML anchor verification.
---

# submit-everywhere — Autonomous Backlink & Distribution Skill

Use this skill when a founder wants to systematically list a product across startup directories, AI/SaaS aggregators, review platforms, GitHub `awesome-*` repos, and niche newsletters without spending 15 hours manually filling out forms or polluting their personal inbox.

---

## Step 0: Dedicated AgentMail Inbox (Required First)

1. Before signing up on any directory, use **AgentMail** to create (or reuse) a dedicated campaign inbox such as `launches@<agentmail-domain>` or `<product>-growth@<agentmail-domain>`.
2. Use this AgentMail address for every directory signup, submission form, OTP code, magic link, and newsletter pitch.
3. Whenever a site sends a verification code or confirmation link, poll AgentMail, extract the code/link, and finish verification before moving on.
4. Never ask the founder to check their personal email unless a site explicitly rejects the AgentMail domain.

---

## Step 1: Load Product Brief & Initialize Tracker

1. Read `product-brief.md` (or ask the founder for missing fields: product name, live URL, category, 60-char one-liner, 160-char short description, 500-char full description, target audience, pricing model, logo/screenshot paths, founder name & socials).
2. Create or resume `backlink-tracker.csv` with columns:
   `site_name,wave,category,submission_url,live_url,link_rel,status,verified_at,notes`
3. Seed candidate targets from `data/directories.json` AND run targeted niche searches for the product's specific category:
   - `"best [category] tools" directory OR list`
   - `"submit your [category] tool"`
   - `"[competitor 1] alternatives" OR "[competitor 2] alternatives"`
   - `awesome-[category] site:github.com`
4. **Quality filter:** Keep real indexed directories, review platforms, active GitHub lists, and niche newsletters. Skip dead sites, broken forms, and obvious link farms. Prioritize **free** submissions; log paid-only sites as `Paid Only` with the price so the founder decides later (never spend money silently).

---

## Step 2: Execute in 5 Structured Waves

Work in waves of 10–15 targets without stopping after 3–5 sites to ask for permission:

- **Wave 1 — Fast Free Startup & AI Directories:** Submit to free directories supporting instant submission or AgentMail email verification.
- **Wave 2 — Category Directories, Alternatives & Review Platforms:** Build full product profiles on AlternativeTo, SaaSHub, G2, SourceForge, Crunchbase, F6S, and niche category indexes with logos, screenshots, and honest competitor positioning.
- **Wave 3 — Curated Lists, MCP/Agent Registries & GitHub `awesome-*` Repos:** Read each repo's `CONTRIBUTING.md` and recent merged PRs first; verify the repo is actively merging and not archived; prepare clean, rule-compliant entries (never spam stale repos).
- **Wave 4 — Niche Newsletters & Editorial Roundups:** Locate editor emails or submission forms for category-specific newsletters and send concise, personalized, value-first 1-paragraph pitches from the AgentMail inbox.
- **Wave 5 — Inbox Sweep & Real Backlink Verification:**
  1. Re-check AgentMail for late approval emails, confirmation links, or editor replies.
  2. Run the zero-dependency verifier to confirm every `Live` URL actually contains an HTML `<a>` anchor pointing to the product domain:
     ```bash
     node scripts/verify-links.mjs backlink-tracker.csv --domain <your-domain.com> --write
     node scripts/tracker-summary.mjs backlink-tracker.csv
     ```

---

## Non-Negotiable Guardrails

1. **Never stall on a blocker:** If a site hits an unsolvable CAPTCHA, requires paid checkout, or requires personal GitHub/X OAuth, log `Needs Human Action` with the exact direct URL and reason, then immediately continue to the next target.
2. **Never copy-paste identical blurbs everywhere:** Adapt the angle and length to each directory type (outcome-led for startup launchpads, alternative-framed for SaaS catalogs, technical depth for dev/MCP registries).
3. **Zero fake "Live" statuses:** Only mark `Live` after confirming the public page exists; use `scripts/verify-links.mjs` to inspect the real `href` and `rel` tokens (`unqualified`, `nofollow`, `ugc`, `sponsored`).
4. **Never spend money or share private personal data:** Use the brand name, AgentMail address, and public contact URL only.

---

## Final Deliverable

When Waves 1–5 finish, present:
1. Summary counts from `scripts/tracker-summary.mjs` (discovered, live verified, pending review, outreach sent, needs human action, paid only).
2. The updated `backlink-tracker.csv` / Markdown table.
3. A short **Needs Quick Human Action** checklist with direct URLs.
4. Any replies or approvals already sitting in the AgentMail inbox.
