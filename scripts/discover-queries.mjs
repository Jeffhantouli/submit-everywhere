#!/usr/bin/env node
/**
 * Zero-dependency tailored discovery query generator & deduplicating CSV merger
 * for submit-everywhere. Generates 40+ niche-specific search queries from a
 * business/website profile so any connected AI agent can curate the maximum
 * number of relevant backlinks, directories, listicles, and newsletters.
 */
import fs from "node:fs";
import path from "node:path";
import { parseCsv, serializeCsv } from "./verify-links.mjs";

export function buildDiscoveryQueries({
  product = "",
  category = "",
  audience = "",
  competitors = [],
  location = "",
  year = String(new Date().getUTCFullYear()),
} = {}) {
  const cat = category.trim() || "SaaS";
  const aud = audience.trim() || "founders";
  const comps = (Array.isArray(competitors) ? competitors : String(competitors || "").split(","))
    .map((c) => c.trim())
    .filter(Boolean);
  const loc = location.trim();

  const buckets = {
    niche_directories: [
      `"${cat}" directory submit`,
      `"submit your ${cat} tool" OR "add your ${cat} tool"`,
      `inurl:submit "${cat}" tools`,
      `"${cat}" tools directory free`,
      `"${cat}" software directory listing`,
      `intitle:"${cat} tools" directory OR catalog`,
      `"${aud}" tools directory submit`,
      `"best ${cat} tools" directory`,
    ],
    competitor_backlink_mirroring: comps.flatMap((comp) => [
      `"${comp}" alternatives`,
      `"${comp}" directory OR "listed on"`,
      `"best ${cat}" "${comp}"`,
      `"${comp}" vs "${cat}"`,
      `"tools like ${comp}"`,
    ]),
    listicles_and_roundups: [
      `"best ${cat} tools" ${year}`,
      `"top ${cat} software" ${year}`,
      `"${cat} tools for ${aud}" ${year}`,
      `"${cat} stack" "${aud}"`,
      `intitle:"resources" "${cat}"`,
      `"favorite ${cat} tools" blog`,
    ],
    github_and_curated_lists: [
      `site:github.com "awesome-${cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}"`,
      `site:github.com "awesome" "${cat}" tools`,
      `site:github.com "awesome" "${aud}"`,
      `site:notion.site "${cat}" tools directory`,
      `site:airtable.com "${cat}" tools`,
    ],
    newsletters_and_podcasts: [
      `"${cat}" newsletter submit OR "tools of the week"`,
      `"${aud}" newsletter "featured tool" OR sponsor OR tip`,
      `site:substack.com "${cat}" tools`,
      `"${cat}" podcast guest OR submit`,
    ],
    communities_and_ecosystems: [
      `site:reddit.com "${cat}" tools OR alternatives`,
      `"${cat}" forum OR community showcase`,
      `"${cat}" marketplace OR integrations directory`,
      `"built with" "${cat}" showcase`,
    ],
  };

  if (loc) {
    buckets.local_and_regional = [
      `"${loc}" business directory free listing`,
      `"${loc}" "${cat}" directory`,
      `"${loc}" chamber of commerce directory`,
      `"${loc}" startups directory submit`,
    ];
  }

  const all = Object.entries(buckets).flatMap(([bucket, queries]) =>
    queries.map((query) => ({ bucket, query })),
  );

  return {
    product: product.trim(),
    category: cat,
    audience: aud,
    competitors: comps,
    location: loc || null,
    totalQueries: all.length,
    buckets,
    all,
  };
}

function dedupeKeyForUrl(rawUrl, fallbackName = "") {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    const multiTenant = new Set(["github.com", "reddit.com", "notion.site", "airtable.com", "substack.com", "medium.com"]);
    if (multiTenant.has(host)) {
      const segs = u.pathname.split("/").filter(Boolean).slice(0, 2).join("/").toLowerCase();
      return segs ? `${host}/${segs}` : host;
    }
    return host;
  } catch {
    return String(fallbackName || "").toLowerCase();
  }
}

export function appendUniqueTargetsToCsv(csvPath, newTargets) {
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
  let records = [];
  if (fs.existsSync(csvPath)) {
    const parsed = parseCsv(fs.readFileSync(csvPath, "utf8"));
    records = parsed.records;
  }

  const seenKeys = new Set(
    records.map((r) => dedupeKeyForUrl(r.submission_url || r.live_url, r.site_name)).filter(Boolean),
  );

  let added = 0;
  for (const t of newTargets) {
    const key = dedupeKeyForUrl(t.submission_url || t.url, t.site_name || t.name);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    records.push({
      site_name: t.site_name || t.name || key,
      wave: String(t.wave || "2"),
      category: t.category || "niche-discovered",
      submission_url: t.submission_url || t.url || "",
      live_url: t.live_url || "",
      link_rel: "",
      status: t.status || "Not Started",
      verified_at: "",
      notes: t.notes || "Discovered via tailored niche sweep",
    });
    added++;
  }

  fs.writeFileSync(csvPath, serializeCsv(headers, records), "utf8");
  return { added, total: records.length };
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    process.stdout.write(
      [
        "Usage:",
        '  node scripts/discover-queries.mjs --category "mobile app marketing" --audience "iOS founders" --competitors "AppTweak,SensorTower" [--location "Toronto"] [--json]',
      ].join("\n") + "\n",
    );
    return;
  }

  const getFlag = (flag) => {
    const idx = args.indexOf(flag);
    return idx !== -1 ? args[idx + 1] : "";
  };

  const plan = buildDiscoveryQueries({
    product: getFlag("--product"),
    category: getFlag("--category"),
    audience: getFlag("--audience"),
    competitors: getFlag("--competitors"),
    location: getFlag("--location"),
  });

  if (args.includes("--json")) {
    process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`);
    return;
  }

  process.stdout.write(`# Tailored Discovery Queries (${plan.totalQueries} total)\n\n`);
  for (const [bucket, queries] of Object.entries(plan.buckets)) {
    process.stdout.write(`## ${bucket.replace(/_/g, " ")}\n`);
    for (const q of queries) process.stdout.write(`- ${q}\n`);
    process.stdout.write("\n");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.stdout.on("error", (err) => {
    if (err && err.code === "EPIPE") process.exit(0);
    throw err;
  });
  main();
}
