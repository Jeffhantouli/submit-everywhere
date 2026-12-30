#!/usr/bin/env node
/**
 * Zero-dependency HTML backlink verifier for submit-everywhere.
 * Fetches each Live URL in a backlink-tracker CSV, follows redirects,
 * inspects actual <a href="..."> elements pointing to --domain, and
 * records observed rel tokens (unqualified | nofollow | ugc | sponsored | missing | unreachable).
 */
import fs from "node:fs";
import path from "node:path";

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  if (rows.length === 0) return { headers: [], records: [] };
  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? "").trim();
    });
    return obj;
  });
  return { headers, records };
}

export function serializeCsv(headers, records) {
  const esc = (val) => {
    const s = String(val ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(",")];
  for (const rec of records) {
    lines.push(headers.map((h) => esc(rec[h] ?? "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}

export function normalizeHost(rawDomain) {
  const cleaned = String(rawDomain || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./i, "")
    .toLowerCase();
  return cleaned;
}

export function inspectHtmlForBacklink(html, targetDomain, baseUrl) {
  const targetHost = normalizeHost(targetDomain);
  if (!targetHost) return { found: false, linkRel: "missing", matchedHref: null };

  const anchorRe = /<a\b([^>]*)>/gi;
  let match;
  const matches = [];

  while ((match = anchorRe.exec(html)) !== null) {
    const attrs = match[1] || "";
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(attrs);
    const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("javascript:")) {
      continue;
    }

    let resolved;
    try {
      resolved = new URL(rawHref, baseUrl);
    } catch {
      continue;
    }

    const host = resolved.hostname.replace(/^www\./i, "").toLowerCase();
    if (host === targetHost || host.endsWith(`.${targetHost}`)) {
      const relMatch = /\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(attrs);
      const rawRel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? "").toLowerCase();
      const tokens = rawRel
        .split(/\s+/)
        .filter((t) => ["nofollow", "ugc", "sponsored"].includes(t));
      matches.push({
        href: resolved.toString(),
        qualifiers: [...new Set(tokens)],
      });
    }
  }

  if (matches.length === 0) {
    return { found: false, linkRel: "missing", matchedHref: null };
  }

  // Prefer an unqualified link if multiple anchors to the target exist on the page
  const unqualified = matches.find((m) => m.qualifiers.length === 0);
  if (unqualified) {
    return { found: true, linkRel: "unqualified", matchedHref: unqualified.href };
  }
  return {
    found: true,
    linkRel: matches[0].qualifiers.join(" "),
    matchedHref: matches[0].href,
  };
}

export async function verifySingleUrl(liveUrl, targetDomain, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(liveUrl, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "submit-everywhere-verifier/1.0 (+https://github.com/Jeffhantouli/submit-everywhere)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) {
      return { ok: false, httpStatus: res.status, linkRel: `unreachable (HTTP ${res.status})`, matchedHref: null };
    }
    const html = await res.text();
    const inspected = inspectHtmlForBacklink(html, targetDomain, res.url || liveUrl);
    return { ok: inspected.found, httpStatus: res.status, ...inspected };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, httpStatus: 0, linkRel: `unreachable (${msg.slice(0, 40)})`, matchedHref: null };
  } finally {
    clearTimeout(timer);
  }
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    process.stdout.write(
      "Usage: node scripts/verify-links.mjs <backlink-tracker.csv> --domain <example.com> [--write]\n",
    );
    return;
  }

  const csvPath = path.resolve(args[0]);
  const domainIdx = args.indexOf("--domain");
  const targetDomain = domainIdx !== -1 ? args[domainIdx + 1] : "";
  const shouldWrite = args.includes("--write");

  if (!targetDomain) {
    process.stderr.write("Error: --domain <yourproduct.com> is required.\n");
    process.exit(1);
  }

  const raw = fs.readFileSync(csvPath, "utf8");
  const { headers, records } = parseCsv(raw);
  const now = new Date().toISOString().slice(0, 10);

  let checked = 0;
  let verifiedLive = 0;
  let missingOrBroken = 0;

  for (const rec of records) {
    if (!rec.live_url || !/^https?:\/\//i.test(rec.live_url)) continue;
    checked++;
    const result = await verifySingleUrl(rec.live_url, targetDomain);
    rec.link_rel = result.linkRel;
    rec.verified_at = now;
    if (result.ok) {
      rec.status = "Live";
      verifiedLive++;
    } else {
      if (rec.status === "Live") rec.status = "Unverified";
      missingOrBroken++;
    }
    process.stdout.write(
      `- ${rec.site_name || rec.live_url}: HTTP ${result.httpStatus || "ERR"} -> ${result.linkRel}\n`,
    );
  }

  if (shouldWrite) {
    fs.writeFileSync(csvPath, serializeCsv(headers, records), "utf8");
    process.stdout.write(`\nUpdated ${csvPath}\n`);
  }

  process.stdout.write(
    `\nSummary: checked=${checked}, verified_live=${verifiedLive}, missing_or_unreachable=${missingOrBroken}\n`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void runCli();
}
