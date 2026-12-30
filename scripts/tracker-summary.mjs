#!/usr/bin/env node
/**
 * Generates a clean Markdown progress summary and Needs Quick Human Action
 * checklist from backlink-tracker.csv (zero runtime dependencies).
 */
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./verify-links.mjs";

export function buildTrackerSummary(records) {
  const counts = {
    total: records.length,
    live: 0,
    unqualifiedLinks: 0,
    pending: 0,
    outreach: 0,
    needsHuman: 0,
    paidOnly: 0,
    other: 0,
  };

  const humanActions = [];
  const paidOptions = [];

  for (const r of records) {
    const st = (r.status || "").toLowerCase();
    if (st === "live") {
      counts.live++;
      if ((r.link_rel || "").toLowerCase() === "unqualified") counts.unqualifiedLinks++;
    } else if (st.includes("pending")) {
      counts.pending++;
    } else if (st.includes("outreach")) {
      counts.outreach++;
    } else if (st.includes("human")) {
      counts.needsHuman++;
      humanActions.push(r);
    } else if (st.includes("paid")) {
      counts.paidOnly++;
      paidOptions.push(r);
    } else {
      counts.other++;
    }
  }

  const lines = [
    "# Backlink & Distribution Summary",
    "",
    `- **Total Targets Tracked:** ${counts.total}`,
    `- **Live Verified:** ${counts.live} (${counts.unqualifiedLinks} unqualified HTML links)`,
    `- **Pending Review:** ${counts.pending}`,
    `- **Outreach Sent:** ${counts.outreach}`,
    `- **Needs Quick Human Action:** ${counts.needsHuman}`,
    `- **Paid Only (Logged for Review):** ${counts.paidOnly}`,
    "",
    "## Full Tracker",
    "",
    "| Site Name | Wave | Category | Live URL | Link Rel | Status | Verified | Notes |",
    "| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |",
  ];

  for (const r of records) {
    lines.push(
      `| ${r.site_name || "-"} | ${r.wave || "-"} | ${r.category || "-"} | ${r.live_url || "-"} | ${r.link_rel || "-"} | ${r.status || "-"} | ${r.verified_at || "-"} | ${r.notes || "-"} |`,
    );
  }

  if (humanActions.length > 0) {
    lines.push("", "## Needs Quick Human Action", "");
    for (const h of humanActions) {
      lines.push(`- **${h.site_name}** (${h.submission_url || h.live_url || "no URL"}) — ${h.notes || "Manual review required"}`);
    }
  }

  if (paidOptions.length > 0) {
    lines.push("", "## Paid Options (For Review)", "");
    for (const p of paidOptions) {
      lines.push(`- **${p.site_name}** (${p.submission_url || "no URL"}) — ${p.notes || "Paid listing"}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    process.stdout.write("Usage: node scripts/tracker-summary.mjs <backlink-tracker.csv> [--out backlink-tracker.md]\n");
    process.exit(0);
  }
  const csvPath = path.resolve(args[0]);
  const outIdx = args.indexOf("--out");
  const { records } = parseCsv(fs.readFileSync(csvPath, "utf8"));
  const md = buildTrackerSummary(records);
  if (outIdx !== -1 && args[outIdx + 1]) {
    const outPath = path.resolve(args[outIdx + 1]);
    fs.writeFileSync(outPath, md, "utf8");
    process.stdout.write(`Wrote ${outPath}\n`);
  } else {
    process.stdout.write(md);
  }
}
