/**
 * Zero-dependency live target discovery engine for submit-everywhere.
 * 1) Queries GitHub's public Search API for actively-maintained `awesome-*` repos in the user's niche.
 * 2) Scrapes public web search results (DuckDuckGo HTML, or Brave Search API if BRAVE_API_KEY is set)
 *    for niche directories, "submit your tool" pages, and competitor-listed platforms.
 * 3) Filters spam/social giants, verifies DNS liveness, deduplicates by domain, and appends to CSV.
 */
import dns from "node:dns/promises";
import { appendUniqueTargetsToCsv, buildDiscoveryQueries } from "../scripts/discover-queries.mjs";

const USER_AGENT = "submit-everywhere/2.5 (+https://github.com/Jeffhantouli/submit-everywhere)";

const BLOCKED_HOSTS = new Set([
  "google.com",
  "bing.com",
  "duckduckgo.com",
  "yahoo.com",
  "youtube.com",
  "youtu.be",
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "linkedin.com",
  "pinterest.com",
  "wikipedia.org",
  "amazon.com",
  "apple.com",
  "play.google.com",
  "quora.com",
  "stackoverflow.com",
]);

function normalizeHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

export function extractDuckDuckGoUrls(html = "") {
  const results = [];
  const seen = new Set();

  // Extract DDG uddg= redirect parameters and direct hrefs on result links
  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let rawHref = m[1].replace(/&amp;/g, "&");
    const label = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    if (rawHref.includes("uddg=")) {
      try {
        const u = new URL(rawHref.startsWith("//") ? `https:${rawHref}` : rawHref, "https://html.duckduckgo.com");
        const target = u.searchParams.get("uddg");
        if (target) rawHref = decodeURIComponent(target);
      } catch {
        continue;
      }
    }

    if (!/^https?:\/\//i.test(rawHref)) continue;
    const host = normalizeHost(rawHref);
    if (!host || BLOCKED_HOSTS.has(host) || seen.has(host)) continue;
    seen.add(host);
    results.push({
      name: label && label.length >= 3 && label.length <= 70 ? label : host,
      url: rawHref,
      host,
    });
  }
  return results;
}

export async function discoverLiveGitHubAwesomeLists({
  category = "",
  keywords = [],
  minStars = 25,
  maxAgeDays = 210,
  fetchImpl = fetch,
} = {}) {
  const terms = [category, ...keywords]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .slice(0, 3);
  if (terms.length === 0) return [];

  const cutoffMs = Date.now() - maxAgeDays * 86400 * 1000;
  const found = new Map();
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
    ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
  };

  for (const term of terms) {
    const q = encodeURIComponent(`awesome ${term} in:name,description archived:false`);
    try {
      const res = await fetchImpl(`https://api.github.com/search/repositories?q=${q}&sort=updated&per_page=12`, {
        headers,
      });
      if (!res.ok) continue;
      const data = await res.json();
      for (const repo of data.items || []) {
        if (repo.archived || repo.disabled) continue;
        if ((repo.stargazers_count || 0) < minStars) continue;
        const pushedMs = Date.parse(repo.pushed_at || 0);
        if (pushedMs && pushedMs < cutoffMs) continue;
        if (found.has(repo.full_name)) continue;
        found.set(repo.full_name, {
          name: repo.full_name,
          url: repo.html_url,
          wave: 3,
          category: "github-awesome",
          notes: `Live GitHub discovery (${repo.stargazers_count} stars, updated ${String(repo.pushed_at || "").slice(0, 10)})`,
        });
      }
    } catch {}
  }

  return Array.from(found.values());
}

export async function discoverLiveWebTargets({
  queries = [],
  ownDomain = "",
  maxQueries = 6,
  checkDns = true,
  fetchImpl = fetch,
  dnsLookup = (h) => dns.lookup(h),
} = {}) {
  const own = ownDomain.replace(/^www\./i, "").toLowerCase();
  const selected = queries.slice(0, maxQueries);
  const byHost = new Map();

  for (const item of selected) {
    const queryStr = typeof item === "string" ? item : item.query;
    const bucket = typeof item === "string" ? "niche-discovered" : item.bucket;

    try {
      let candidates = [];
      if (process.env.BRAVE_API_KEY) {
        const res = await fetchImpl(
          `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(queryStr)}&count=10`,
          { headers: { Accept: "application/json", "X-Subscription-Token": process.env.BRAVE_API_KEY } },
        );
        if (res.ok) {
          const data = await res.json();
          candidates = (data?.web?.results || []).map((r) => ({
            name: r.title || normalizeHost(r.url),
            url: r.url,
            host: normalizeHost(r.url),
          }));
        }
      } else {
        const res = await fetchImpl(
          `https://html.duckduckgo.com/html/?q=${encodeURIComponent(queryStr)}`,
          { headers: { "User-Agent": USER_AGENT, Accept: "text/html" } },
        );
        if (res.ok) {
          candidates = extractDuckDuckGoUrls(await res.text());
        }
      }

      for (const c of candidates) {
        if (!c.host || c.host === own || BLOCKED_HOSTS.has(c.host) || byHost.has(c.host)) continue;
        byHost.set(c.host, {
          name: c.name.slice(0, 70),
          url: c.url,
          host: c.host,
          wave: bucket === "newsletters_and_podcasts" ? 4 : 2,
          category: bucket || "niche-discovered",
          notes: `Live web discovery (${queryStr.slice(0, 60)})`,
        });
      }
    } catch {}
  }

  const rawList = Array.from(byHost.values());
  if (!checkDns) return rawList;

  const verified = [];
  await Promise.all(
    rawList.map(async (entry) => {
      try {
        await dnsLookup(entry.host);
        verified.push(entry);
      } catch {}
    }),
  );
  return verified;
}

export async function runLiveDiscoverySweep({
  product = "",
  category = "",
  audience = "",
  competitors = [],
  location = "",
  ownDomain = "",
  csvPath = null,
  maxWebQueries = 6,
  checkDns = true,
  fetchImpl = fetch,
  dnsLookup,
} = {}) {
  const plan = buildDiscoveryQueries({ product, category, audience, competitors, location });

  // Pick a balanced spread across niche directories, competitor mirroring, listicles, and newsletters
  const prioritizedQueries = [
    ...(plan.buckets.niche_directories || []).slice(0, 2).map((q) => ({ bucket: "niche-directory", query: q })),
    ...(plan.buckets.competitor_backlink_mirroring || []).slice(0, 2).map((q) => ({ bucket: "competitor-mirror", query: q })),
    ...(plan.buckets.listicles_and_roundups || []).slice(0, 1).map((q) => ({ bucket: "listicle-outreach", query: q })),
    ...(plan.buckets.newsletters_and_podcasts || []).slice(0, 1).map((q) => ({ bucket: "newsletter", query: q })),
    ...(plan.buckets.local_and_regional || []).slice(0, 1).map((q) => ({ bucket: "local-directory", query: q })),
  ];

  const [githubTargets, webTargets] = await Promise.all([
    discoverLiveGitHubAwesomeLists({ category, keywords: competitors.slice(0, 1), fetchImpl }),
    discoverLiveWebTargets({
      queries: prioritizedQueries,
      ownDomain,
      maxQueries: maxWebQueries,
      checkDns,
      fetchImpl,
      dnsLookup,
    }),
  ]);

  const discovered = [...githubTargets, ...webTargets];
  let merged = { added: 0, total: discovered.length };
  if (csvPath && discovered.length > 0) {
    merged = appendUniqueTargetsToCsv(csvPath, discovered);
  }

  return {
    githubFound: githubTargets.length,
    webFound: webTargets.length,
    totalDiscovered: discovered.length,
    merged,
    discovered,
  };
}
