# Setup for Claude Code (AgentMail + Playwright Browser)

1. Install the `submit-everywhere` skill:
```bash
npx skills add Jeffhantouli/submit-everywhere
```

2. Connect **AgentMail MCP** (for dedicated inbox creation + automatic verification links/OTPs) and **Playwright MCP** (for headless/headed browser form filling):
```bash
# Playwright MCP (official Microsoft Playwright MCP server)
claude mcp add playwright -- npx -y @playwright/mcp@latest

# AgentMail MCP (get an API key at https://agentmail.to)
claude mcp add agentmail --env AGENTMAIL_API_KEY=your_key -- npx -y agentmail-mcp
```

3. Fill out `product-brief.md` (copy from `templates/product-brief.md`) and tell Claude Code:
> "Run the submit-everywhere skill using product-brief.md. Start by creating an AgentMail inbox, then execute Waves 1 through 5 and verify every Live link with scripts/verify-links.mjs."
