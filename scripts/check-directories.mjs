#!/usr/bin/env node
/**
 * Zero-dependency helper to filter, DNS-check, or seed backlink-tracker.csv
 * from data/directories.json (243 curated targets across 14 tiers).
 */
import dns from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serializeCsv } from "./verify-links.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDataPath = path.resolve(__dirname, "../data/directories.json");

export function loadDirectories(filePath = defaultDataPath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8")).targets || [];
}

export function filterDirectories(targets, { wave, tier, freeOnly } = {}) {
  return targets.filter((t) => {
    if (wave && Number(t.wave) !== Number(wave)) return false;
    if (tier && t.tier !== tier && t.category !== tier) return false;
    if (freeOnly && t.pricing !== "free") return false;
    return true;
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("-h") || args.includes("--help")) {
    process.stdout.write(
      [
        "Usage:",
        "  node scripts/check-directories.mjs [--wave 1|2|3|4] [--tier ai|saas|mcp-agent|...] [--free-only]",
        "  node scripts/check-directories.mjs --seed-csv backlink-tracker.csv [--tier ai]",
        "  node scripts/check-directories.mjs --check-dns",
      ].join("\n") + "\n",
    );
    return;
  }

  const getFlag = (flag) => {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : undefined;
  };

  const targets = loadDirectories();
  const filtered = filterDirectories(targets, {
    wave: getFlag("--wave"),
    tier: getFlag("--tier"),
    freeOnly: args.includes("--free-only"),
  });

  const seedCsvPath = getFlag("--seed-csv");
  if (seedCsvPath) {
    const headers = [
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
    const records = filtered.map((t) => ({
      site_name: t.name,
      wave: String(t.wave),
      category: t.category,
      submission_url: t.url,
      live_url: "",
      link_rel: "",
      status: "Not Started",
      verified_at: "",
      notes: t.notes,
    }));
    const outPath = path.resolve(seedCsvPath);
    fs.writeFileSync(outPath, serializeCsv(headers, records), "utf8");
    process.stdout.write(`Seeded ${records.length} targets into ${outPath}\n`);
    return;
  }

  if (args.includes("--check-dns")) {
    let alive = 0;
    const dead = [];
    await Promise.all(
      filtered.map(async (t) => {
        const host = new URL(t.url).hostname;
        try {
          await dns.lookup(host);
          alive++;
        } catch {
          dead.push(`${t.id} (${host})`);
        }
      }),
    );
    process.stdout.write(`DNS check: ${alive}/${filtered.length} alive, ${dead.length} failed\n`);
    if (dead.length > 0) {
      process.stdout.write(`Failed: ${dead.join(", ")}\n`);
      process.exit(1);
    }
    return;
  }

  const byTier = {};
  for (const t of filtered) byTier[t.tier] = (byTier[t.tier] || 0) + 1;
  process.stdout.write(`Matched ${filtered.length} targets:\n`);
  for (const [tier, count] of Object.entries(byTier).sort((a, b) => b[1] - a[1])) {
    process.stdout.write(`  - ${tier}: ${count}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void main();
}
