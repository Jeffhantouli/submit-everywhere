import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectHtmlForBacklink, parseCsv, serializeCsv, verifySingleUrl } from "../scripts/verify-links.mjs";
import { buildTrackerSummary } from "../scripts/tracker-summary.mjs";
import { filterDirectories, loadDirectories } from "../scripts/check-directories.mjs";
import { appendUniqueTargetsToCsv, buildDiscoveryQueries } from "../scripts/discover-queries.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

let server;
let baseUrl;

before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/unqualified") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end('<html><body><a href="https://traqt.net/mcp">Traqt</a></body></html>');
      return;
    }
    if (req.url === "/nofollow") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end('<html><body><a href="https://www.traqt.net" rel="noopener nofollow ugc">Traqt</a></body></html>');
      return;
    }
    if (req.url === "/missing") {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end('<html><body><p>Pending moderation</p></body></html>');
      return;
    }
    res.writeHead(404);
    res.end("Not Found");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe("data/directories.json", () => {
  test("contains 200+ valid unique entries across waves 1-4 and filters cleanly", () => {
    const targets = loadDirectories();
    assert.ok(Array.isArray(targets) && targets.length >= 200, `Expected >=200 targets, got ${targets.length}`);
    const ids = new Set();
    for (const t of targets) {
      assert.ok(t.id && !ids.has(t.id), `Duplicate or empty id: ${t.id}`);
      ids.add(t.id);
      assert.ok(t.name && t.tier && /^https?:\/\//.test(t.url));
      assert.ok([1, 2, 3, 4].includes(t.wave));
    }
    const aiOnly = filterDirectories(targets, { tier: "ai" });
    assert.ok(aiOnly.length >= 20);
    const wave1Free = filterDirectories(targets, { wave: 1, freeOnly: true });
    assert.ok(wave1Free.length >= 10);
  });
});

describe("verify-links.mjs", () => {
  test("classifies unqualified, nofollow/ugc, missing, and 404 pages accurately", async () => {
    const r1 = await verifySingleUrl(`${baseUrl}/unqualified`, "traqt.net");
    assert.equal(r1.ok, true);
    assert.equal(r1.linkRel, "unqualified");

    const r2 = await verifySingleUrl(`${baseUrl}/nofollow`, "https://www.traqt.net");
    assert.equal(r2.ok, true);
    assert.equal(r2.linkRel, "nofollow ugc");

    const r3 = await verifySingleUrl(`${baseUrl}/missing`, "traqt.net");
    assert.equal(r3.ok, false);
    assert.equal(r3.linkRel, "missing");

    const r4 = await verifySingleUrl(`${baseUrl}/404`, "traqt.net");
    assert.equal(r4.ok, false);
    assert.match(r4.linkRel, /unreachable \(HTTP 404\)/);
  });

  test("prefers unqualified anchor when both nofollow and unqualified anchors exist", () => {
    const html = '<a href="https://acme.dev" rel="nofollow">A</a><a href="https://acme.dev/docs">B</a>';
    const res = inspectHtmlForBacklink(html, "acme.dev", "https://example.org");
    assert.equal(res.found, true);
    assert.equal(res.linkRel, "unqualified");
  });

  test("round-trips CSV cleanly including commas inside quoted notes", () => {
    const csv = 'site_name,status,notes\n"Product Hunt",Live,"Launched Tue, 12:01 AM"\n';
    const parsed = parseCsv(csv);
    assert.equal(parsed.records.length, 1);
    assert.equal(parsed.records[0].notes, "Launched Tue, 12:01 AM");
    assert.equal(serializeCsv(parsed.headers, parsed.records), 'site_name,status,notes\nProduct Hunt,Live,"Launched Tue, 12:01 AM"\n');
  });
});

describe("tracker-summary.mjs", () => {
  test("summarizes counts, Needs Human Action, and Paid Options sections", () => {
    const md = buildTrackerSummary([
      { site_name: "SaaSHub", wave: "2", category: "alternatives", live_url: "https://saashub.com/acme", link_rel: "unqualified", status: "Live", verified_at: "2026-12-30", notes: "Verified" },
      { site_name: "Product Hunt", wave: "1", category: "launchpad", submission_url: "https://producthunt.com", status: "Needs Human Action", notes: "Needs personal login" },
      { site_name: "PaidDir", wave: "1", category: "ai", submission_url: "https://paiddir.example", status: "Paid Only", notes: "$49 listing" },
    ]);
    assert.match(md, /Live Verified:\*\* 1 \(1 unqualified HTML links\)/);
    assert.match(md, /## Needs Quick Human Action/);
    assert.match(md, /Product Hunt/);
    assert.match(md, /## Paid Options \(For Review\)/);
    assert.match(md, /\$49 listing/);
  });
});

describe("discover-queries.mjs", () => {
  test("generates tailored niche, competitor-mirroring, and local queries and deduplicates CSV merges", () => {
    const plan = buildDiscoveryQueries({
      product: "Traqt",
      category: "mobile app marketing",
      audience: "iOS founders",
      competitors: ["AppTweak", "SensorTower", "Astro"],
      location: "Toronto",
    });
    assert.ok(plan.totalQueries >= 40, `Expected >=40 queries, got ${plan.totalQueries}`);
    assert.equal(plan.buckets.competitor_backlink_mirroring.length, 15);
    assert.ok(plan.buckets.local_and_regional.length >= 4);

    const tmpFile = path.join(os.tmpdir(), `submit-everywhere-${Date.now()}.csv`);
    try {
      const r1 = appendUniqueTargetsToCsv(tmpFile, [
        { name: "DirA", url: "https://dir-a.example/submit", wave: 2, category: "niche" },
        { name: "DirA Dup", url: "https://www.dir-a.example/add", wave: 2, category: "niche" },
        { name: "DirB", url: "https://dir-b.example/submit", wave: 2, category: "niche" },
      ]);
      assert.equal(r1.added, 2);
      assert.equal(r1.total, 2);
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });
});
