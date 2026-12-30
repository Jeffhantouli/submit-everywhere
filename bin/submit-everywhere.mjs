#!/usr/bin/env node
/**
 * submit-everywhere v2.0 — Unified Flagship CLI
 * Commands: init | discover | next | verify | dashboard | run | mcp | check-dns
 */
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { loadDirectories } from "../scripts/check-directories.mjs";
import { buildDiscoveryQueries } from "../scripts/discover-queries.mjs";
import { buildTrackerSummary } from "../scripts/tracker-summary.mjs";
import { parseCsv, serializeCsv, verifySingleUrl } from "../scripts/verify-links.mjs";
import { generateDashboardFile } from "../src/dashboard.mjs";
import { startMcpStdioServer } from "../src/mcp-server.mjs";
import { runAutonomousWave } from "../src/runner.mjs";
import { analyzeWebsiteAndInit } from "../src/site-analyzer.mjs";

const USAGE = `
submit-everywhere v2.0.0 — Autonomous Backlink, Directory & Launch-Sweep Engine

Usage:
  submit-everywhere init <url> [--competitors "A,B,C"] [--category "..."] [--location "..."] [--dir .submit-everywhere]
      Crawl your site, download brand assets, audit Launch & AI-Search Readiness (0-100),
      auto-write product-brief.md, rank 243+ baseline targets, generate 40+ niche queries,
      and render report.html (Mission Control Dashboard).

  submit-everywhere discover --category "<niche>" [--audience "..."] [--competitors "A,B,C"] [--location "..."]
      Generate 40+ tailored niche & competitor-mirroring search queries.

  submit-everywhere next [--batch 10] [--wave 1] [--dir .submit-everywhere]
      Print the next unsubmitted wave of targets.

  submit-everywhere run [--wave 1] [--limit 10] [--headless] [--dry-run] [--dir .submit-everywhere]
      Run the autonomous Playwright + AgentMail form-filling & email-verification engine.

  submit-everywhere verify [--domain yoursite.com] [--dir .submit-everywhere]
      Verify real HTTP status and HTML <a> anchors for every Live URL and refresh report.html.

  submit-everywhere dashboard [--dir .submit-everywhere]
      Rebuild the self-contained interactive HTML Mission Control Dashboard (report.html).

  submit-everywhere mcp
      Start the stateful stdio MCP server for Claude Code, Cursor, Codex, and Replit Agent.

  submit-everywhere check-dns
      Verify all 243 baseline catalog domains resolve live via DNS.
`;

function getFlag(args, name, fallback = "") {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === "-h" || cmd === "--help") {
    process.stdout.write(USAGE);
    return;
  }

  if (cmd === "mcp") {
    startMcpStdioServer();
    return;
  }

  const workDir = path.resolve(getFlag(args, "--dir", ".submit-everywhere"));

  if (cmd === "init") {
    const url = args[1];
    if (!url || url.startsWith("--")) {
      process.stderr.write("Usage: submit-everywhere init <https://yourwebsite.com> [--competitors \"A,B,C\"]\n");
      process.exit(1);
    }
    const competitors = getFlag(args, "--competitors", "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    process.stdout.write(`\nAnalyzing ${url}...\n`);
    const res = await analyzeWebsiteAndInit({
      url,
      outDir: workDir,
      categoryOverride: getFlag(args, "--category", ""),
      audienceOverride: getFlag(args, "--audience", ""),
      competitors,
      location: getFlag(args, "--location", ""),
      downloadAssets: !args.includes("--no-assets"),
      includeAllBaseline: args.includes("--all-baseline"),
    });

    const reportHtmlPath = path.join(workDir, "report.html");
    generateDashboardFile({
      csvPath: res.paths.trackerCsvPath,
      briefJsonPath: res.paths.briefJsonPath,
      outHtmlPath: reportHtmlPath,
    });

    const r = res.brief.readiness;
    process.stdout.write(`\n✓ Product detected:   ${res.brief.productName} (${res.brief.domain})\n`);
    process.stdout.write(`✓ Category / Signals: ${res.brief.category} [${res.brief.signals.join(", ") || "general"}]\n`);
    process.stdout.write(`✓ Readiness Audit:    ${r.score}/100 (Grade ${r.grade})\n`);
    for (const c of r.checks) {
      process.stdout.write(`    ${c.passed ? "✓" : "!"} ${c.label} — ${c.detail}\n`);
    }
    process.stdout.write(`\n✓ Baseline queue:     ${res.matchedTargets.length} relevant targets seeded (from ${res.brief.totalCatalogCount})\n`);
    process.stdout.write(`✓ Niche queries:      ${res.discoveryPlan.totalQueries} tailored discovery queries written\n`);
    process.stdout.write(`✓ Mission Control:    ${reportHtmlPath}\n`);
    process.stdout.write(`\nNext step:\n  • Connect via MCP ("submit-everywhere mcp") in Claude Code / Cursor / Codex\n  • Or run headless: submit-everywhere run --wave 1 --limit 10 --dry-run\n\n`);
    return;
  }

  if (cmd === "discover") {
    const plan = buildDiscoveryQueries({
      product: getFlag(args, "--product", ""),
      category: getFlag(args, "--category", ""),
      audience: getFlag(args, "--audience", ""),
      competitors: getFlag(args, "--competitors", ""),
      location: getFlag(args, "--location", ""),
    });
    if (args.includes("--json")) {
      process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
      return;
    }
    process.stdout.write(`# Tailored Discovery Queries (${plan.totalQueries} total)\n\n`);
    for (const [bucket, qs] of Object.entries(plan.buckets)) {
      process.stdout.write(`## ${bucket.replace(/_/g, " ")}\n`);
      for (const q of qs) process.stdout.write(`- ${q}\n`);
      process.stdout.write("\n");
    }
    return;
  }

  if (cmd === "next") {
    const csvPath = path.join(workDir, "backlink-tracker.csv");
    if (!fs.existsSync(csvPath)) {
      process.stderr.write(`No tracker found at ${csvPath}. Run "submit-everywhere init <url>" first.\n`);
      process.exit(1);
    }
    const batch = Math.max(1, Number(getFlag(args, "--batch", "10")));
    const wave = getFlag(args, "--wave", "");
    const { records } = parseCsv(fs.readFileSync(csvPath, "utf8"));
    const items = records
      .filter((r) => /^(not started|)$/i.test((r.status || "").trim()) && (!wave || String(r.wave) === String(wave)))
      .slice(0, batch);
    process.stdout.write(`Next ${items.length} targets:\n`);
    for (const r of items) {
      process.stdout.write(`  [W${r.wave}] ${r.site_name} (${r.category}) -> ${r.submission_url}\n`);
    }
    return;
  }

  if (cmd === "verify") {
    const csvPath = path.join(workDir, "backlink-tracker.csv");
    const briefJsonPath = path.join(workDir, "product-brief.json");
    const reportHtmlPath = path.join(workDir, "report.html");
    const brief = fs.existsSync(briefJsonPath) ? JSON.parse(fs.readFileSync(briefJsonPath, "utf8")) : null;
    const domain = getFlag(args, "--domain", brief?.domain || "");
    if (!domain) {
      process.stderr.write("Provide --domain yoursite.com or run init first.\n");
      process.exit(1);
    }
    const { headers, records } = parseCsv(fs.readFileSync(csvPath, "utf8"));
    const liveRows = records.filter((r) => (r.live_url || "").trim().startsWith("http"));
    for (const row of liveRows) {
      const outcome = await verifySingleUrl(row.live_url.trim(), domain);
      row.link_rel = outcome.classification;
      row.verified_at = new Date().toISOString().slice(0, 10);
      process.stdout.write(`[${outcome.classification}] ${row.site_name} -> ${row.live_url}\n`);
    }
    fs.writeFileSync(csvPath, serializeCsv(headers, records), "utf8");
    fs.writeFileSync(path.join(workDir, "backlink-tracker.md"), buildTrackerSummary(records), "utf8");
    generateDashboardFile({ csvPath, briefJsonPath, outHtmlPath: reportHtmlPath });
    process.stdout.write(`\nVerified ${liveRows.length} URLs and refreshed ${reportHtmlPath}\n`);
    return;
  }

  if (cmd === "dashboard") {
    const csvPath = path.join(workDir, "backlink-tracker.csv");
    const briefJsonPath = path.join(workDir, "product-brief.json");
    const outHtmlPath = path.resolve(getFlag(args, "--out", path.join(workDir, "report.html")));
    const res = generateDashboardFile({ csvPath, briefJsonPath, outHtmlPath });
    process.stdout.write(`Generated Mission Control Dashboard (${res.totalRecords} targets): ${res.outHtmlPath}\n`);
    return;
  }

  if (cmd === "run") {
    await runAutonomousWave({
      workDir,
      wave: getFlag(args, "--wave", "") || null,
      limit: Number(getFlag(args, "--limit", "10")),
      headless: !args.includes("--headed"),
      dryRun: args.includes("--dry-run"),
      inboxUsername: getFlag(args, "--inbox", "launches"),
      emailOverride: getFlag(args, "--email", ""),
    });
    return;
  }

  if (cmd === "check-dns") {
    const targets = loadDirectories();
    let alive = 0;
    const dead = [];
    await Promise.all(
      targets.map(async (t) => {
        const host = new URL(t.url).hostname;
        try {
          await dns.lookup(host);
          alive++;
        } catch {
          dead.push(`${t.id} (${host})`);
        }
      }),
    );
    process.stdout.write(`DNS check: ${alive}/${targets.length} alive, ${dead.length} failed\n`);
    if (dead.length) process.exit(1);
    return;
  }

  process.stderr.write(`Unknown command: ${cmd}\n${USAGE}`);
  process.exit(1);
}

process.stdout.on("error", (err) => {
  if (err && err.code === "EPIPE") process.exit(0);
  throw err;
});

void main().catch((err) => {
  process.stderr.write(`Error: ${err.message}\n`);
  process.exit(1);
});
