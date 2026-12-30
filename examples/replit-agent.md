# Setup for Replit Agent (Zero Local Install)

1. Connect the **AgentMail** integration in your Replit project's Integrations panel.
2. Open [`PROMPT.md`](../PROMPT.md) and fill in the bracketed fields under **PRODUCT BRIEF**.
3. Paste the completed prompt into Replit Agent (which already has built-in browser subagent + AgentMail access).
4. Once Waves 1–5 complete, run the verifier in Shell to confirm every Live backlink:
```bash
node scripts/verify-links.mjs backlink-tracker.csv --domain yourproduct.com --write
node scripts/tracker-summary.mjs backlink-tracker.csv
```
