---
name: submit-everywhere
description: Run an autonomous, business-tailored backlink, directory, competitor-mirroring, awesome-list, and newsletter distribution sweep for any website using Browser automation + AgentMail auto-verification and real HTML anchor verification. Works with Claude Code, Cursor, Codex, Replit Agent, OpenClaw, and Gemini CLI.
---

# submit-everywhere — Tailored Autonomous Backlink & Distribution Skill

Use this skill whenever a founder gives you a website or product brief and wants to maximize legitimate, verified backlinks and directory listings across the web without spending 15+ hours filling out forms manually or spamming their personal inbox.

---

## Step 0: Read the User's Website + Create Dedicated AgentMail Inbox

1. **Inspect the target website first:** If the user only gave a URL (or a short description), fetch their live site (homepage, pricing, docs/about) to extract:
   - Exact business type (SaaS, mobile app, dev tool, AI product, ecommerce, agency, local business, open-source, marketplace)
   - Core niche / vertical, target audience, pricing model, geography (global vs. local), and **3–5 direct competitors**
   - Pre-sized copy variants (40 / 60 / 160 / 500 chars) + 3 angle variants saved into `product-brief.md`
2. **Create a dedicated AgentMail inbox first:** Before signing up on any site, use **AgentMail** to create (or reuse) a campaign inbox (e.g., `launches@<agentmail-domain>` or `<product>-growth@<agentmail-domain>`).
   - Use this AgentMail address for **every** directory signup, submission form, OTP code, magic link, and editor outreach email.
   - Poll AgentMail automatically whenever a site sends a confirmation link or code, complete verification immediately, and never bother the user's personal inbox unless a site strictly rejects the AgentMail domain.

---

## Step 1: Maximum Tailored Discovery Sweep (Do NOT Rely Only on Static Lists)

The 243 targets in `data/directories.json` are only your **baseline floor**. Your job is to curate the **largest possible high-quality, business-specific target list** for this exact website:

1. **Filter the 243-site baseline to relevant tiers:** Seed `backlink-tracker.csv` with every tier in `data/directories.json` that fits this business (e.g., keep SaaS/AI/MCP/dev tiers for software; skip MCP/dev-only directories for a local or consumer brand and expand vertical/local directories instead).
2. **Generate & execute tailored live searches:** Run:
   ```bash
   node scripts/discover-queries.mjs \
     --product "<name>" \
     --category "<specific niche>" \
     --audience "<target buyer>" \
     --competitors "<comp1,comp2,comp3>" \
     [--location "<city/region if local>"]
   ```
   Execute these searches across **all 7 discovery channels** using whatever web search / browser tools your agent has:
   - **Channel A — Industry & Vertical Directories:** Find niche directories built specifically for this business's industry (fintech, health, Shopify/ecommerce, mobile apps, real estate, legal, creator tools, education, B2B, etc.).
   - **Channel B — Competitor Backlink Mirroring (Highest ROI):** Search where the top 3–5 competitors are already listed (`"<competitor>" alternatives`, `"best <niche> tools" "<competitor>"`, `"<competitor>" directory`). Every legitimate directory or listicle that already lists a direct competitor is a high-probability target for this business.
   - **Channel C — "Submit Your Tool" & Resource Pages:** Search `inurl:submit "<niche>"`, `"add your <niche> tool"`, `intitle:"resources" "<niche>"`, public Notion/Airtable curated tool bases.
   - **Channel D — GitHub `awesome-*` & Open Lists:** Search GitHub for actively-merging `awesome-*` repos relevant to the niche (verify recent merges and read `CONTRIBUTING.md` before proposing entries).
   - **Channel E — Niche Newsletters, Podcasts & Editorial Roundups:** Find editors and tip forms for vertical newsletters, Substack roundups, and "best tools" blog posts.
   - **Channel F — Partner & Integration Marketplaces:** Identify ecosystems the business touches (Shopify, Stripe, Chrome, Slack, Notion, Zapier, WordPress, Apple/Google stores, etc.) and queue applicable partner directories.
   - **Channel G — Local / Regional Directories (if geographically relevant):** City directories, Chambers of Commerce, regional startup maps, and country-specific business indexes.
3. **Deduplicate & Quality-Filter:** Append every newly discovered real, indexed target into `backlink-tracker.csv` (deduplicated by domain). Skip dead sites, broken forms, and obvious spam link farms. Log paid-only targets as `Paid Only` with price for human review — never spend money silently.

---

## Step 2: Execute in Continuous Waves + Iterative Expansion Rounds

Work in **waves of 10–15 targets at a time**, continuing straight from one wave to the next without stopping early to ask "Want me to keep going?":

- **Wave 1 — Fast Free General & AI/Startup Launchpads:** Submit to every matching free site supporting instant submission or AgentMail verification.
- **Wave 2 — Business-Specific Vertical Directories, Competitor Alternatives & Review Platforms:** Build rich profiles with logos, screenshots, and honest competitor mapping on AlternativeTo, SaaSHub, G2, SourceForge, Crunchbase, plus every vertical directory found in Step 1.
- **Wave 3 — Curated Lists, MCP/Agent/Ecosystem Marketplaces & Active GitHub `awesome-*` Repos:** Match each repo/marketplace's exact formatting rules.
- **Wave 4 — High-DR Profile/Content Platforms, Resource Pages & Niche Newsletter Outreach:** Create high-DR brand/content profiles and send concise, personalized 1-paragraph pitches from the AgentMail inbox to relevant newsletter editors and "best of" listicle authors.
- **Expansion Loop (Maximize Link Count):** While executing Waves 1–4, whenever you encounter a meta-directory, a "places we submitted" post, or a newly spotted competitor, mine its listings for additional legitimate targets, append new domains to `backlink-tracker.csv`, and run another wave until every quality free target for this business is exhausted.
- **Wave 5 — AgentMail Sweep & Real HTML Backlink Verification:**
  1. Re-check AgentMail for all late verification emails, approval links, or editor replies and complete them.
  2. Run the zero-dependency verifier to inspect real HTTP status and HTML `<a>` anchors on every `Live` URL:
     ```bash
     node scripts/verify-links.mjs backlink-tracker.csv --domain <your-domain> --write
     node scripts/tracker-summary.mjs backlink-tracker.csv --out backlink-tracker.md
     ```

---

## Non-Negotiable Guardrails

1. **Never stall on a single blocker:** If a site has an unsolvable CAPTCHA, requires paid checkout, or requires personal GitHub/X/Google OAuth, log `Needs Human Action` (or `Paid Only`) with the exact direct URL and reason, then immediately move on.
2. **Vary descriptions naturally:** Adapt title, tagline, angle, and length to fit each site's audience and character limit — never copy-paste identical paragraphs across dozens of directories.
3. **Zero hallucinated "Live" statuses:** Only mark `Live` after verifying the public page and checking the real HTML `<a>` link with `scripts/verify-links.mjs`.
4. **Never spend money or leak private personal data:** Use brand name, AgentMail inbox, and public contact URL only.

---

## Final Deliverable

1. Total targets discovered (baseline + tailored niche discoveries), verified live links (with unqualified vs. nofollow counts), pending review, outreach sent, needs human action, and paid only.
2. Updated `backlink-tracker.csv` and `backlink-tracker.md`.
3. Short **Needs Quick Human Action** checklist with direct URLs.
4. Any editor replies or approvals received in AgentMail.
