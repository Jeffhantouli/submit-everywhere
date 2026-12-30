/**
 * Zero-dependency website crawler, launch/GEO readiness auditor,
 * business-type classifier, directory relevance scorer, and brief generator.
 */
import fs from "node:fs";
import path from "node:path";
import { loadDirectories } from "../scripts/check-directories.mjs";
import { buildDiscoveryQueries } from "../scripts/discover-queries.mjs";
import { serializeCsv } from "../scripts/verify-links.mjs";

const USER_AGENT = "submit-everywhere/2.0 (+https://github.com/Jeffhantouli/submit-everywhere)";

function decodeEntities(str = "") {
  return String(str)
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html = "") {
  return decodeEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  );
}

function extractMeta(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta\\b[^>]*\\b(?:name|property)\\s*=\\s*["']${escaped}["'][^>]*\\bcontent\\s*=\\s*["']([^"']+)["']`, "i"),
    new RegExp(`<meta\\b[^>]*\\bcontent\\s*=\\s*["']([^"']+)["'][^>]*\\b(?:name|property)\\s*=\\s*["']${escaped}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = re.exec(html);
    if (m && m[1]) return decodeEntities(m[1]);
  }
  return "";
}

function extractLinkHref(html, relPattern) {
  const re = new RegExp(`<link\\b[^>]*\\brel\\s*=\\s*["'][^"']*${relPattern}[^"']*["'][^>]*>`, "i");
  const tag = re.exec(html)?.[0];
  if (!tag) return "";
  const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
  return href ? decodeEntities(href) : "";
}

function resolveUrl(base, maybeRelative) {
  if (!maybeRelative) return "";
  try {
    return new URL(maybeRelative, base).toString();
  } catch {
    return "";
  }
}

function trimToChars(text, maxChars) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s-]+$/, "") + "…";
}

export function extractSiteMetadata(html, baseUrl) {
  const title = decodeEntities(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || "");
  const description =
    extractMeta(html, "description") ||
    extractMeta(html, "og:description") ||
    extractMeta(html, "twitter:description");
  const ogTitle = extractMeta(html, "og:title") || title;
  const ogSiteName = extractMeta(html, "og:site_name");
  const ogImage = resolveUrl(baseUrl, extractMeta(html, "og:image") || extractMeta(html, "twitter:image"));
  const favicon = resolveUrl(
    baseUrl,
    extractLinkHref(html, "apple-touch-icon") || extractLinkHref(html, "icon") || "/favicon.ico",
  );
  const canonical = resolveUrl(baseUrl, extractLinkHref(html, "canonical"));

  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map((m) => stripTags(m[1]))
    .filter(Boolean)
    .slice(0, 3);
  const h2Matches = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((m) => stripTags(m[1]))
    .filter(Boolean)
    .slice(0, 8);

  const jsonLdTypes = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed) ? parsed : parsed["@graph"] || [parsed];
      for (const item of items) {
        if (item && item["@type"]) {
          const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
          jsonLdTypes.push(...types);
        }
      }
    } catch {}
  }

  const parsedUrl = new URL(baseUrl);
  const host = parsedUrl.hostname.replace(/^www\./i, "");
  const ghParts = host === "github.com" ? parsedUrl.pathname.split("/").filter(Boolean) : [];
  const guessedName =
    (ghParts.length >= 2 ? ghParts[1] : "") ||
    ogSiteName ||
    title.split(/\s*[|\-–—:]\s*/)[0]?.trim() ||
    host.split(".")[0].replace(/^./, (c) => c.toUpperCase());

  const bodyText = stripTags(html).slice(0, 8000);
  const fullCorpus = `${title} ${description} ${h1Matches.join(" ")} ${h2Matches.join(" ")} ${bodyText}`.toLowerCase();

  return {
    url: baseUrl,
    domain: host,
    productName: guessedName,
    title,
    ogTitle,
    description,
    ogImage,
    favicon,
    canonical,
    h1s: h1Matches,
    h2s: h2Matches,
    jsonLdTypes: [...new Set(jsonLdTypes)],
    fullCorpus,
  };
}

export function classifyBusinessSignals(corpus = "") {
  const text = String(corpus).toLowerCase();
  const signals = {
    ai: /\b(ai|llm|agent|gpt|claude|gemini|generative|copilot|automation|machine learning|neural)\b/.test(text),
    mcp: /\b(mcp|model context protocol|claude code|cursor plugin|agent skill|openclaw|tool calling)\b/.test(text),
    dev: /\b(api|sdk|cli|open[- ]source|github|developer|typescript|python|docker|webhook|npm|pypi)\b/.test(text),
    saas: /\b(saas|dashboard|workspace|analytics|crm|workflow|subscription|free trial|pricing|b2b|teams)\b/.test(text),
    mobile: /\b(ios|android|app store|google play|mobile app|expo|react native|swift|aso)\b/.test(text),
    nocode: /\b(no[- ]code|low[- ]code|drag[- ]and[- ]drop|zapier|airtable|webflow|bubble|notion)\b/.test(text),
    design: /\b(design|ui|ux|figma|prototype|mockup|landing page|template|creative|brand|video)\b/.test(text),
    ecommerce: /\b(shopify|storefront|checkout|cart|ecommerce|e-commerce|merchant|dropship|retail)\b/.test(text),
    local: /\b(book an appointment|near you|clinic|restaurant|dental|plumbing|real estate|local business|serving)\b/.test(text),
  };

  let primaryCategory = "SaaS";
  if (signals.mobile && signals.ai) primaryCategory = "AI mobile app growth";
  else if (signals.mcp) primaryCategory = "MCP & AI developer tools";
  else if (signals.ai && signals.dev) primaryCategory = "AI developer tools";
  else if (signals.ai) primaryCategory = "AI productivity software";
  else if (signals.dev) primaryCategory = "Developer tools";
  else if (signals.ecommerce) primaryCategory = "E-commerce software";
  else if (signals.design) primaryCategory = "Design & creative tools";
  else if (signals.nocode) primaryCategory = "No-code tools";
  else if (signals.local) primaryCategory = "Local business services";

  const activeTags = Object.entries(signals)
    .filter(([, v]) => v)
    .map(([k]) => k);

  return { primaryCategory, signals, activeTags };
}

export function evaluateReadiness({ meta, robotsTxt = "", llmsTxtOk = false, sitemapOk = false }) {
  const checks = [];

  const titleLen = (meta.title || "").length;
  checks.push({
    id: "title",
    label: "Concise SEO title (10–65 chars)",
    passed: titleLen >= 10 && titleLen <= 65,
    weight: 15,
    detail: titleLen ? `${titleLen} chars: "${trimToChars(meta.title, 70)}"` : "Missing <title> tag",
    fix: "Keep <title> between 30 and 60 characters so directories do not truncate your headline.",
  });

  const descLen = (meta.description || "").length;
  checks.push({
    id: "meta_description",
    label: "Meta description present (50–170 chars)",
    passed: descLen >= 50 && descLen <= 170,
    weight: 15,
    detail: descLen ? `${descLen} chars found` : "Missing meta description",
    fix: "Add a crisp 120–155 char <meta name=\"description\">; many directories auto-import it.",
  });

  checks.push({
    id: "og_image",
    label: "Open Graph preview image (og:image)",
    passed: Boolean(meta.ogImage),
    weight: 15,
    detail: meta.ogImage || "No og:image found",
    fix: "Add a 1200x630 <meta property=\"og:image\"> so launchpads display a rich card automatically.",
  });

  checks.push({
    id: "favicon",
    label: "Brand icon / favicon link",
    passed: Boolean(meta.favicon),
    weight: 10,
    detail: meta.favicon || "No favicon link detected",
    fix: "Expose a crisp 512x512 apple-touch-icon or PNG favicon for auto-imported directory logos.",
  });

  checks.push({
    id: "json_ld",
    label: "Structured data (JSON-LD Schema)",
    passed: meta.jsonLdTypes.length > 0,
    weight: 15,
    detail: meta.jsonLdTypes.length ? `Types: ${meta.jsonLdTypes.join(", ")}` : "No JSON-LD schema found",
    fix: "Add SoftwareApplication / Organization JSON-LD to strengthen entity clarity for Google & LLMs.",
  });

  const blockedAiBots = [];
  for (const bot of ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"]) {
    const blockRe = new RegExp(`User-agent:\\s*${bot}[\\s\\S]{0,120}?Disallow:\\s*/\\s*(?:$|\\n)`, "i");
    if (blockRe.test(robotsTxt)) blockedAiBots.push(bot);
  }
  checks.push({
    id: "ai_crawlers",
    label: "AI search crawlers allowed in robots.txt",
    passed: blockedAiBots.length === 0,
    weight: 10,
    detail: blockedAiBots.length ? `Blocked: ${blockedAiBots.join(", ")}` : "No major AI search bots blocked",
    fix: "Allow GPTBot, OAI-SearchBot, ClaudeBot, and PerplexityBot so directory citations reinforce AI answers.",
  });

  checks.push({
    id: "llms_txt",
    label: "Agent-readable /llms.txt published",
    passed: llmsTxtOk,
    weight: 10,
    detail: llmsTxtOk ? "/llms.txt returned HTTP 200" : "/llms.txt not found",
    fix: "Publish /llms.txt summarizing your product, docs, and pricing to unlock llms.txt directories & GEO visibility.",
  });

  checks.push({
    id: "sitemap",
    label: "XML sitemap reachable (/sitemap.xml)",
    passed: sitemapOk,
    weight: 10,
    detail: sitemapOk ? "/sitemap.xml returned HTTP 200" : "/sitemap.xml not found",
    fix: "Serve /sitemap.xml so crawlers discover your landing and comparison pages faster.",
  });

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : "D";
  return { score, grade, checks };
}

export function scoreAndFilterDirectories(targets, signals, { includeAllBaseline = false } = {}) {
  const scored = targets.map((t) => {
    let relevance = 60;
    if (t.tier === "launchpad" || t.tier === "saas" || t.tier === "content-profile") relevance = 88;
    if (t.tier === "indie-launch") relevance = signals.local ? 40 : 80;
    if (t.tier === "ai") relevance = signals.ai ? 96 : 25;
    if (t.tier === "mcp-agent") relevance = signals.mcp ? 99 : signals.ai && signals.dev ? 70 : 10;
    if (t.tier === "github-awesome") relevance = signals.dev || signals.mcp || signals.ai ? 90 : 25;
    if (t.tier === "dev") relevance = signals.dev ? 94 : 20;
    if (t.tier === "no-code") relevance = signals.nocode ? 92 : signals.saas ? 55 : 20;
    if (t.tier === "vertical") {
      if (t.category === "design-showcase") relevance = signals.design || signals.saas ? 85 : 55;
      else relevance = signals.saas ? 80 : 45;
    }
    if (t.tier === "press-blog") relevance = signals.local ? 92 : 76;
    if (t.tier === "community" || t.tier === "newsletter") relevance = 82;
    if (t.tier === "integration") relevance = signals.saas || signals.dev ? 74 : 25;
    if (t.pricing === "free") relevance = Math.min(100, relevance + 4);
    return { ...t, relevance };
  });

  const filtered = includeAllBaseline ? scored : scored.filter((t) => t.relevance >= 50);
  filtered.sort((a, b) => a.wave - b.wave || b.relevance - a.relevance || a.name.localeCompare(b.name));
  return filtered;
}

export function buildCopyBuckets(meta, classification) {
  const baseTagline = meta.h1s[0] || meta.ogTitle || meta.title || `${meta.productName} — ${classification.primaryCategory}`;
  const baseShort = meta.description || `${meta.productName} helps teams succeed faster with ${classification.primaryCategory.toLowerCase()}.`;
  const h2Summary = meta.h2s.slice(0, 4).join(". ");
  const fullDesc = `${baseShort}${h2Summary ? ` Key capabilities: ${h2Summary}.` : ""} Learn more at ${meta.url}.`;

  return {
    tagline40: trimToChars(baseTagline, 40),
    oneLiner60: trimToChars(baseTagline, 60),
    short160: trimToChars(baseShort, 160),
    full500: trimToChars(fullDesc, 500),
    angles: {
      builder: trimToChars(`${meta.productName}: ${baseShort}`, 200),
      outcome: trimToChars(`Cut manual busywork with ${meta.productName} — ${baseShort}`, 200),
      comparison: trimToChars(`Looking for a faster ${classification.primaryCategory.toLowerCase()} alternative? ${meta.productName} delivers ${baseShort}`, 220),
    },
  };
}

async function fetchTextSafe(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "user-agent": USER_AGENT, accept: "text/html,text/plain,*/*" },
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, finalUrl: res.url || url, text };
  } catch (err) {
    return { ok: false, status: 0, finalUrl: url, text: "", error: err?.cause?.code || err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function downloadAssetSafe(url, outDir, baseName) {
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "user-agent": USER_AGENT } });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    let ext = ".png";
    if (ct.includes("svg")) ext = ".svg";
    else if (ct.includes("jpeg") || ct.includes("jpg")) ext = ".jpg";
    else if (ct.includes("webp")) ext = ".webp";
    else if (ct.includes("icon") || url.endsWith(".ico")) ext = ".ico";
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100 || buf.length > 8 * 1024 * 1024) return null;
    fs.mkdirSync(outDir, { recursive: true });
    const filePath = path.join(outDir, `${baseName}${ext}`);
    fs.writeFileSync(filePath, buf);
    return filePath;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function generateGeoFixFiles(meta, classification, copy, outDir) {
  const fixesDir = path.join(outDir, "fixes");
  fs.mkdirSync(fixesDir, { recursive: true });

  const llmsTxtPath = path.join(fixesDir, "llms.txt");
  const llmsTxt = [
    `# ${meta.productName}`,
    "",
    `> ${copy.short160}`,
    "",
    `## Overview`,
    `- Website: ${meta.url}`,
    `- Category: ${classification.primaryCategory}`,
    `- Summary: ${copy.full500}`,
    "",
    ...(meta.h2s.length
      ? ["## Key Capabilities", ...meta.h2s.slice(0, 6).map((h) => `- ${h}`), ""]
      : []),
    "## Links",
    `- [Homepage](${meta.url}): Main product overview and pricing`,
    "",
  ].join("\n");
  fs.writeFileSync(llmsTxtPath, llmsTxt, "utf8");

  const schemaPath = path.join(fixesDir, "schema.jsonld");
  const schemaObj = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: meta.productName,
        url: meta.url,
        applicationCategory: classification.primaryCategory,
        description: copy.short160,
        ...(meta.ogImage ? { image: meta.ogImage } : {}),
      },
      {
        "@type": "Organization",
        name: meta.productName,
        url: meta.url,
        ...(meta.favicon ? { logo: meta.favicon } : {}),
      },
    ],
  };
  fs.writeFileSync(schemaPath, `${JSON.stringify(schemaObj, null, 2)}\n`, "utf8");

  const robotsPath = path.join(fixesDir, "robots-ai-snippet.txt");
  const robotsSnippet = [
    "# Allow major AI search & answer-engine crawlers",
    "User-agent: GPTBot",
    "Allow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: ClaudeBot",
    "Allow: /",
    "",
    "User-agent: PerplexityBot",
    "Allow: /",
    "",
  ].join("\n");
  fs.writeFileSync(robotsPath, robotsSnippet, "utf8");

  // Protect per-site credentials and raw proof screenshots from accidental git commits
  const gitignorePath = path.join(outDir, ".gitignore");
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, "credentials.json\nproof/\n", "utf8");
  }

  return { llmsTxtPath, schemaPath, robotsPath };
}

export async function analyzeWebsiteAndInit({
  url,
  outDir = ".submit-everywhere",
  categoryOverride = "",
  audienceOverride = "",
  competitors = [],
  location = "",
  downloadAssets = true,
  includeAllBaseline = false,
} = {}) {
  const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const origin = new URL(normalizedUrl).origin;

  const [homeRes, robotsRes, llmsRes, sitemapRes] = await Promise.all([
    fetchTextSafe(normalizedUrl, 12000),
    fetchTextSafe(`${origin}/robots.txt`, 6000),
    fetchTextSafe(`${origin}/llms.txt`, 6000),
    fetchTextSafe(`${origin}/sitemap.xml`, 6000),
  ]);

  if (!homeRes.ok && !homeRes.text) {
    throw new Error(`Could not fetch ${normalizedUrl}: ${homeRes.error || `HTTP ${homeRes.status}`}`);
  }

  const meta = extractSiteMetadata(homeRes.text, homeRes.finalUrl || normalizedUrl);
  const classification = classifyBusinessSignals(meta.fullCorpus);
  if (categoryOverride) classification.primaryCategory = categoryOverride;

  const readiness = evaluateReadiness({
    meta,
    robotsTxt: robotsRes.ok ? robotsRes.text : "",
    llmsTxtOk: llmsRes.ok && llmsRes.text.trim().length > 20,
    sitemapOk: sitemapRes.ok && /<urlset|<sitemapindex/i.test(sitemapRes.text),
  });

  const copy = buildCopyBuckets(meta, classification);
  const allTargets = loadDirectories();
  const matchedTargets = scoreAndFilterDirectories(allTargets, classification.signals, { includeAllBaseline });

  const audience = audienceOverride || (classification.signals.dev ? "developers and technical founders" : "founders and growth teams");
  const discoveryPlan = buildDiscoveryQueries({
    product: meta.productName,
    category: classification.primaryCategory,
    audience,
    competitors,
    location,
  });

  fs.mkdirSync(outDir, { recursive: true });
  const assetsDir = path.join(outDir, "assets");
  const downloadedAssets = {};
  if (downloadAssets) {
    const [ogFile, iconFile] = await Promise.all([
      downloadAssetSafe(meta.ogImage, assetsDir, "og-preview"),
      downloadAssetSafe(meta.favicon, assetsDir, "logo-icon"),
    ]);
    if (ogFile) downloadedAssets.ogImage = ogFile;
    if (iconFile) downloadedAssets.favicon = iconFile;
  }

  const fixFiles = generateGeoFixFiles(meta, classification, copy, outDir);

  const brief = {
    generatedAt: new Date().toISOString(),
    url: meta.url,
    domain: meta.domain,
    productName: meta.productName,
    category: classification.primaryCategory,
    audience,
    competitors: discoveryPlan.competitors,
    location: location || null,
    signals: classification.activeTags,
    assets: {
      ogImageUrl: meta.ogImage,
      faviconUrl: meta.favicon,
      local: downloadedAssets,
    },
    fixFiles,
    copy,
    readiness,
    baselineMatchedCount: matchedTargets.length,
    totalCatalogCount: allTargets.length,
    discoveryQueryCount: discoveryPlan.totalQueries,
  };

  // Write brief JSON + Markdown
  const briefJsonPath = path.join(outDir, "product-brief.json");
  const briefMdPath = path.join(outDir, "product-brief.md");
  fs.writeFileSync(briefJsonPath, `${JSON.stringify(brief, null, 2)}\n`, "utf8");

  const briefMd = [
    `# Product Brief — ${brief.productName}`,
    "",
    `- **Website URL:** ${brief.url}`,
    `- **Domain:** ${brief.domain}`,
    `- **Detected Category:** ${brief.category}`,
    `- **Target Audience:** ${brief.audience}`,
    `- **Detected Signals:** ${brief.signals.join(", ") || "general"}`,
    `- **Competitors:** ${brief.competitors.length ? brief.competitors.join(", ") : "(add 3–5 direct competitors for competitor backlink mirroring)"}`,
    `- **Launch & AI-Search Readiness:** **${readiness.score}/100 (Grade ${readiness.grade})**`,
    "",
    "## Pre-Sized Copy Buckets (Auto-Drafted)",
    `- **Tagline (<= 40 chars):** ${copy.tagline40}`,
    `- **One-Liner (<= 60 chars):** ${copy.oneLiner60}`,
    `- **Short Description (<= 160 chars):** ${copy.short160}`,
    `- **Full Description (<= 500 chars):** ${copy.full500}`,
    "",
    "## Angle Variants (Avoid Copy-Paste Duplication)",
    `- **Builder Angle:** ${copy.angles.builder}`,
    `- **Outcome Angle:** ${copy.angles.outcome}`,
    `- **Comparison Angle:** ${copy.angles.comparison}`,
    "",
    "## Pre-Submission Readiness Audit",
    ...readiness.checks.map((c) => `- [${c.passed ? "x" : " "}] **${c.label}** — ${c.detail}${c.passed ? "" : ` (Fix: ${c.fix})`}`),
    "",
  ].join("\n");
  fs.writeFileSync(briefMdPath, briefMd, "utf8");

  // Write discovery queries Markdown
  const discoveryMdPath = path.join(outDir, "discovery-queries.md");
  const discLines = [`# Tailored Discovery Queries for ${brief.productName} (${discoveryPlan.totalQueries} queries)`, ""];
  for (const [bucket, queries] of Object.entries(discoveryPlan.buckets)) {
    discLines.push(`## ${bucket.replace(/_/g, " ")}`);
    for (const q of queries) discLines.push(`- \`${q}\``);
    discLines.push("");
  }
  fs.writeFileSync(discoveryMdPath, discLines.join("\n"), "utf8");

  // Seed backlink-tracker.csv (ranked by wave + relevance)
  const trackerCsvPath = path.join(outDir, "backlink-tracker.csv");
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
  const records = matchedTargets.map((t) => ({
    site_name: t.name,
    wave: String(t.wave),
    category: t.category,
    submission_url: t.url,
    live_url: "",
    link_rel: "",
    status: "Not Started",
    verified_at: "",
    notes: `[match:${t.relevance}%] ${t.notes}`,
  }));
  fs.writeFileSync(trackerCsvPath, serializeCsv(headers, records), "utf8");

  return {
    brief,
    paths: {
      outDir,
      briefJsonPath,
      briefMdPath,
      discoveryMdPath,
      trackerCsvPath,
      fixFiles,
    },
    matchedTargets,
    discoveryPlan,
  };
}
