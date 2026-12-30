/**
 * Zero-dependency stateful MCP (Model Context Protocol) stdio server for submit-everywhere.
 * Works natively with Claude Code, Cursor, OpenAI Codex, Windsurf, Replit Agent, and Gemini CLI.
 * Persists every wave, discovery, and HTML verification atomically to disk so agents never lose
 * campaign state across context compactions or long multi-hundred-site runs.
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { appendUniqueTargetsToCsv, buildDiscoveryQueries } from "../scripts/discover-queries.mjs";
import { buildTrackerSummary } from "../scripts/tracker-summary.mjs";
import { parseCsv, serializeCsv, verifySingleUrl } from "../scripts/verify-links.mjs";
import { generateDashboardFile } from "./dashboard.mjs";
import { runLiveDiscoverySweep } from "./live-discovery.mjs";
import { runOutreachCommand } from "./outreach.mjs";
import { analyzeWebsiteAndInit } from "./site-analyzer.mjs";

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "submit-everywhere", version: "2.5.0" };

export const MCP_TOOLS = [
  {
    name: "analyze_site",
    description:
      "Crawl a website URL, download brand logo/OG assets, run the 0–100 Launch & AI-Search Readiness audit, auto-draft product-brief.md, score and seed matching targets from the 243-site baseline into backlink-tracker.csv, and build report.html.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Website URL to analyze (e.g. https://yourproduct.com)" },
        workDir: { type: "string", description: "Campaign directory (default: .submit-everywhere)" },
        category: { type: "string", description: "Optional niche/category override" },
        audience: { type: "string", description: "Optional target audience override" },
        competitors: { type: "array", items: { type: "string" }, description: "3-5 direct competitor names" },
        location: { type: "string", description: "Optional city/region for local businesses" },
      },
      required: ["url"],
    },
  },
  {
    name: "get_campaign_status",
    description:
      "Return live campaign counts (total, verified live, unqualified dofollow, nofollow, pending, needs human action, paid, remaining) and readiness grade.",
    inputSchema: {
      type: "object",
      properties: { workDir: { type: "string", description: "Campaign directory (default: .submit-everywhere)" } },
    },
  },
  {
    name: "next_wave",
    description:
      "Return the next batch of unsubmitted targets from backlink-tracker.csv along with pre-sized product copy buckets so the agent can execute continuously and resume cleanly across sessions.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string", description: "Campaign directory (default: .submit-everywhere)" },
        batchSize: { type: "integer", description: "Number of targets to return (default: 10, max: 25)" },
        wave: { type: "integer", description: "Optional wave filter (1, 2, 3, or 4)" },
      },
    },
  },
  {
    name: "record_submission",
    description:
      "Atomically update a target's status, live_url, link_rel, and notes in backlink-tracker.csv (creating the row if new) and refresh backlink-tracker.md + report.html.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string" },
        site_name: { type: "string" },
        submission_url: { type: "string" },
        status: {
          type: "string",
          enum: ["Live", "Pending Review", "Outreach Sent", "Needs Human Action", "Paid Only", "Skipped"],
        },
        live_url: { type: "string" },
        link_rel: { type: "string" },
        wave: { type: "integer" },
        category: { type: "string" },
        notes: { type: "string" },
      },
      required: ["site_name", "status"],
    },
  },
  {
    name: "generate_discovery_queries",
    description:
      "Generate 40+ business-specific search queries across 7 channels (niche directories, competitor backlink mirroring, 2026 listicles, GitHub awesome lists, newsletters, communities, and local directories).",
    inputSchema: {
      type: "object",
      properties: {
        product: { type: "string" },
        category: { type: "string" },
        audience: { type: "string" },
        competitors: { type: "array", items: { type: "string" } },
        location: { type: "string" },
      },
      required: ["category"],
    },
  },
  {
    name: "add_discovered_targets",
    description:
      "Deduplicate by domain and append newly discovered niche directories, competitor-listed platforms, awesome lists, or newsletters directly into backlink-tracker.csv.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string" },
        targets: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              url: { type: "string" },
              wave: { type: "integer" },
              category: { type: "string" },
              notes: { type: "string" },
            },
            required: ["name", "url"],
          },
        },
      },
      required: ["targets"],
    },
  },
  {
    name: "verify_backlinks",
    description:
      "Run real HTTP + HTML <a> anchor verification on every Live row in backlink-tracker.csv, recording whether each link is unqualified (dofollow), nofollow/ugc/sponsored, missing, or unreachable, and refresh report.html.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string" },
        domain: { type: "string", description: "Target domain to verify (defaults to product-brief.json domain)" },
      },
    },
  },
  {
    name: "generate_dashboard",
    description:
      "Build or refresh the self-contained interactive HTML Mission Control Dashboard (report.html) and Markdown summary (backlink-tracker.md).",
    inputSchema: {
      type: "object",
      properties: { workDir: { type: "string" } },
    },
  },
  {
    name: "discover_live_targets",
    description:
      "Live-query GitHub Search API (active awesome-* repos) and public web search (niche directories, competitor-listed platforms, newsletters), verify DNS liveness, deduplicate, and auto-append into backlink-tracker.csv.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string" },
        category: { type: "string" },
        audience: { type: "string" },
        competitors: { type: "array", items: { type: "string" } },
        location: { type: "string" },
      },
    },
  },
  {
    name: "draft_or_send_outreach",
    description:
      "Draft a tailored 1-paragraph Wave 4 newsletter/listicle pitch (safe preview by default), optionally send via AgentMail when send=true, or poll AgentMail for human editor replies when checkReplies=true.",
    inputSchema: {
      type: "object",
      properties: {
        workDir: { type: "string" },
        targetName: { type: "string" },
        targetCategory: { type: "string" },
        recipientName: { type: "string" },
        to: { type: "string" },
        send: { type: "boolean" },
        checkReplies: { type: "boolean" },
      },
    },
  },
];

function getCampaignPaths(workDir = ".submit-everywhere") {
  const dir = path.resolve(workDir);
  return {
    dir,
    csvPath: path.join(dir, "backlink-tracker.csv"),
    mdPath: path.join(dir, "backlink-tracker.md"),
    briefJsonPath: path.join(dir, "product-brief.json"),
    reportHtmlPath: path.join(dir, "report.html"),
  };
}

function readBriefSafe(briefJsonPath) {
  if (!fs.existsSync(briefJsonPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(briefJsonPath, "utf8"));
  } catch {
    return null;
  }
}

export async function executeMcpTool(name, args = {}) {
  const paths = getCampaignPaths(args.workDir);

  if (name === "analyze_site") {
    const res = await analyzeWebsiteAndInit({
      url: args.url,
      outDir: paths.dir,
      categoryOverride: args.category || "",
      audienceOverride: args.audience || "",
      competitors: args.competitors || [],
      location: args.location || "",
      downloadAssets: true,
    });
    generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
    return {
      productName: res.brief.productName,
      domain: res.brief.domain,
      category: res.brief.category,
      readinessScore: res.brief.readiness.score,
      readinessGrade: res.brief.readiness.grade,
      failingReadinessChecks: res.brief.readiness.checks.filter((c) => !c.passed).map((c) => ({ label: c.label, fix: c.fix })),
      baselineTargetsSeeded: res.matchedTargets.length,
      discoveryQueriesGenerated: res.discoveryPlan.totalQueries,
      files: { ...res.paths, reportHtmlPath: paths.reportHtmlPath },
    };
  }

  if (name === "get_campaign_status") {
    const { records } = fs.existsSync(paths.csvPath) ? parseCsv(fs.readFileSync(paths.csvPath, "utf8")) : { records: [] };
    const brief = readBriefSafe(paths.briefJsonPath);
    const live = records.filter((r) => (r.status || "").toLowerCase() === "live");
    return {
      productName: brief?.productName || null,
      domain: brief?.domain || null,
      readinessScore: brief?.readiness?.score ?? null,
      total: records.length,
      live: live.length,
      unqualifiedDofollow: live.filter((r) => (r.link_rel || "").toLowerCase() === "unqualified").length,
      nofollowOrUgc: live.filter((r) => /nofollow|ugc|sponsored/i.test(r.link_rel || "")).length,
      pendingOrOutreach: records.filter((r) => /pending|outreach/i.test(r.status || "")).length,
      needsHumanAction: records.filter((r) => /human/i.test(r.status || "")).length,
      paidOnly: records.filter((r) => /paid/i.test(r.status || "")).length,
      notStarted: records.filter((r) => /^(not started|)$/i.test((r.status || "").trim())).length,
      reportHtmlPath: paths.reportHtmlPath,
    };
  }

  if (name === "next_wave") {
    if (!fs.existsSync(paths.csvPath)) {
      throw new Error(`No tracker found at ${paths.csvPath}. Call analyze_site first.`);
    }
    const batchSize = Math.min(25, Math.max(1, Number(args.batchSize || 10)));
    const { records } = parseCsv(fs.readFileSync(paths.csvPath, "utf8"));
    const brief = readBriefSafe(paths.briefJsonPath);
    const remaining = records.filter((r) => {
      const idle = /^(not started|)$/i.test((r.status || "").trim());
      const waveOk = !args.wave || Number(r.wave) === Number(args.wave);
      return idle && waveOk;
    });
    return {
      remainingTotal: remaining.length,
      batch: remaining.slice(0, batchSize),
      copyBuckets: brief?.copy || null,
      localAssets: brief?.assets?.local || null,
    };
  }

  if (name === "record_submission") {
    fs.mkdirSync(paths.dir, { recursive: true });
    const defaultHeaders = [
      "site_name",
      "wave",
      "category",
      "submission_url",
      "live_url",
      "link_rel",
      "status",
      "verified_at",
      "notes",
    ];
    let headers = defaultHeaders;
    let records = [];
    if (fs.existsSync(paths.csvPath)) {
      const parsed = parseCsv(fs.readFileSync(paths.csvPath, "utf8"));
      if (parsed.headers.length) headers = parsed.headers;
      records = parsed.records;
    }
    const targetName = String(args.site_name || "").trim().toLowerCase();
    let row = records.find((r) => (r.site_name || "").trim().toLowerCase() === targetName);
    if (!row) {
      row = {
        site_name: args.site_name,
        wave: String(args.wave || 2),
        category: args.category || "niche-discovered",
        submission_url: args.submission_url || "",
        live_url: "",
        link_rel: "",
        status: args.status,
        verified_at: "",
        notes: "",
      };
      records.push(row);
    }
    row.status = args.status;
    if (args.submission_url) row.submission_url = args.submission_url;
    if (args.live_url !== undefined) row.live_url = args.live_url;
    if (args.link_rel !== undefined) row.link_rel = args.link_rel;
    if (args.notes !== undefined) row.notes = args.notes;
    row.verified_at = new Date().toISOString().slice(0, 10);

    fs.writeFileSync(paths.csvPath, serializeCsv(headers, records), "utf8");
    fs.writeFileSync(paths.mdPath, buildTrackerSummary(records), "utf8");
    generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
    return { updated: row.site_name, status: row.status, totalRows: records.length };
  }

  if (name === "generate_discovery_queries") {
    return buildDiscoveryQueries({
      product: args.product || "",
      category: args.category || "",
      audience: args.audience || "",
      competitors: args.competitors || [],
      location: args.location || "",
    });
  }

  if (name === "add_discovered_targets") {
    fs.mkdirSync(paths.dir, { recursive: true });
    const res = appendUniqueTargetsToCsv(paths.csvPath, args.targets || []);
    generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
    return res;
  }

  if (name === "verify_backlinks") {
    if (!fs.existsSync(paths.csvPath)) throw new Error(`Missing tracker at ${paths.csvPath}`);
    const brief = readBriefSafe(paths.briefJsonPath);
    const domain = args.domain || brief?.domain;
    if (!domain) throw new Error("Provide domain or run analyze_site first.");
    const { headers, records } = parseCsv(fs.readFileSync(paths.csvPath, "utf8"));
    const liveRows = records.filter((r) => (r.live_url || "").trim().startsWith("http"));
    const checked = [];
    for (const row of liveRows) {
      const outcome = await verifySingleUrl(row.live_url.trim(), domain);
      row.link_rel = outcome.classification;
      row.verified_at = new Date().toISOString().slice(0, 10);
      if (outcome.classification === "unqualified" || outcome.classification.includes("nofollow") || outcome.classification.includes("ugc")) {
        row.status = "Live";
      }
      checked.push({ site: row.site_name, live_url: row.live_url, classification: outcome.classification, httpStatus: outcome.httpStatus });
    }
    fs.writeFileSync(paths.csvPath, serializeCsv(headers, records), "utf8");
    fs.writeFileSync(paths.mdPath, buildTrackerSummary(records), "utf8");
    generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
    return { domain, verifiedCount: checked.length, results: checked, reportHtmlPath: paths.reportHtmlPath };
  }

  if (name === "generate_dashboard") {
    const { records } = fs.existsSync(paths.csvPath) ? parseCsv(fs.readFileSync(paths.csvPath, "utf8")) : { records: [] };
    fs.mkdirSync(paths.dir, { recursive: true });
    fs.writeFileSync(paths.mdPath, buildTrackerSummary(records), "utf8");
    return generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
  }

  if (name === "discover_live_targets") {
    const brief = readBriefSafe(paths.briefJsonPath);
    fs.mkdirSync(paths.dir, { recursive: true });
    const res = await runLiveDiscoverySweep({
      product: brief?.productName || "",
      category: args.category || brief?.category || "SaaS",
      audience: args.audience || brief?.audience || "founders",
      competitors: args.competitors || brief?.competitors || [],
      location: args.location || brief?.location || "",
      ownDomain: brief?.domain || "",
      csvPath: paths.csvPath,
    });
    generateDashboardFile({
      csvPath: paths.csvPath,
      briefJsonPath: paths.briefJsonPath,
      outHtmlPath: paths.reportHtmlPath,
    });
    return res;
  }

  if (name === "draft_or_send_outreach") {
    return runOutreachCommand({
      workDir: paths.dir,
      targetName: args.targetName || "",
      targetCategory: args.targetCategory || "newsletter",
      recipientName: args.recipientName || "",
      to: args.to || "",
      send: Boolean(args.send),
      checkReplies: Boolean(args.checkReplies),
    });
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

export async function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  const { id, method, params } = msg;

  if (method === "notifications/initialized") return null;
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };

  if (method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } };
  }

  if (method === "tools/call") {
    try {
      const output = await executeMcpTool(params?.name, params?.arguments || {});
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: `Error: ${err.message}` }],
          isError: true,
        },
      };
    }
  }

  if (id === undefined) return null;
  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

export function startMcpStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = await handleJsonRpcMessage(req);
      if (res) process.stdout.write(`${JSON.stringify(res)}\n`);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: `Parse error: ${err.message}` } })}\n`,
      );
    }
  });
}
