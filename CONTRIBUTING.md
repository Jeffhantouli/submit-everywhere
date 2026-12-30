# Contributing to submit-everywhere

Pull requests are welcome — especially:
- Adding verified, active, free-tier directories or niche newsletters to `data/directories.json`
- Removing dead, parked, or paid-only directories from `data/directories.json`
- Improving HTML backlink verification edge cases in `scripts/verify-links.mjs`

## Rules for `data/directories.json`
1. Only add real, indexed sites (no link farms, badge-swap rings, or parked domains).
2. Keep `id` unique and lowercase-kebab-case.
3. Verify `npm test` passes before opening a PR (`node --test tests/*.test.mjs`).
