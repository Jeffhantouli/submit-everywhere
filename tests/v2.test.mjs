import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { AgentMailClient, extractVerificationArtifacts } from "../src/agentmail.mjs";
import { escapeHtml, renderMissionControlHtml } from "../src/dashboard.mjs";
import { handleJsonRpcMessage } from "../src/mcp-server.mjs";
import { detectPageBlockers, mapFieldValueHeuristically, runAutonomousWave } from "../src/runner.mjs";
import {
  analyzeWebsiteAndInit,
  classifyBusinessSignals,
  evaluateReadiness,
  extractSiteMetadata,
} from "../src/site-analyzer.mjs";

function makeTempDir(prefix = "se-v2-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("v2 site-analyzer.mjs", () => {
  test("crawls live HTTP site, audits readiness, drafts brief, seeds ranked targets, and builds files", async () => {
    const server = http.createServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("User-agent: *\nAllow: /\n");
      } else if (req.url === "/llms.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("# DemoApp\nAI developer MCP toolkit for shipping faster.\n");
      } else if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end("<urlset><url><loc>https://demo.example/</loc></url></urlset>");
      } else {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<!doctype html><html><head>
          <title>DemoApp — AI Developer MCP Toolkit</title>
          <meta name="description" content="Ship AI agents, MCP servers, and SaaS workflows faster with zero boilerplate and instant analytics.">
          <meta property="og:site_name" content="DemoApp">
          <meta property="og:image" content="https://demo.example/og.png">
          <link rel="icon" href="/favicon.ico">
          <script type="application/ld+json">{"@type":"SoftwareApplication","name":"DemoApp"}</script>
        </head><body>
          <h1>Build AI & MCP Workflows Faster</h1>
          <h2>Instant Developer API</h2>
          <h2>Zero-Boilerplate SaaS Dashboard</h2>
        </body></html>`);
      }
    });

    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const tmpDir = makeTempDir();

    try {
      const res = await analyzeWebsiteAndInit({
        url: `http://127.0.0.1:${port}`,
        outDir: tmpDir,
        competitors: ["RivalOne", "RivalTwo"],
        downloadAssets: false,
      });

      assert.equal(res.brief.productName, "DemoApp");
      assert.equal(res.brief.readiness.score, 100);
      assert.equal(res.brief.readiness.grade, "A");
      assert.ok(res.matchedTargets.length >= 150, `Expected >=150 matched targets, got ${res.matchedTargets.length}`);
      assert.ok(res.discoveryPlan.totalQueries >= 35);
      assert.ok(fs.existsSync(res.paths.briefMdPath));
      assert.ok(fs.existsSync(res.paths.trackerCsvPath));
      assert.ok(fs.existsSync(res.paths.discoveryMdPath));
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("flags blocked AI bots and missing llms.txt in readiness audit", () => {
    const meta = extractSiteMetadata("<html><head><title>Short</title></head><body><h1>Local Plumbing Clinic</h1></body></html>", "https://local.example");
    const cls = classifyBusinessSignals(meta.fullCorpus);
    assert.equal(cls.signals.local, true);
    const audit = evaluateReadiness({
      meta,
      robotsTxt: "User-agent: GPTBot\nDisallow: /\n",
      llmsTxtOk: false,
      sitemapOk: false,
    });
    assert.ok(audit.score < 50);
    const aiCheck = audit.checks.find((c) => c.id === "ai_crawlers");
    assert.equal(aiCheck.passed, false);
  });
});

describe("v2 dashboard.mjs", () => {
  test("renders offline HTML Mission Control dashboard with KPIs and escapes unsafe input", () => {
    const html = renderMissionControlHtml({
      brief: {
        productName: "Acme <script>alert(1)</script>",
        url: "https://acme.example",
        domain: "acme.example",
        readiness: {
          score: 85,
          grade: "B",
          checks: [{ id: "title", label: "Title", passed: true, detail: "OK", fix: "" }],
        },
      },
      records: [
        { site_name: "SaaSHub", wave: "2", category: "alternatives", submission_url: "https://saashub.com", live_url: "https://saashub.com/acme", link_rel: "unqualified", status: "Live", notes: "Verified" },
        { site_name: "Product Hunt", wave: "1", category: "launchpad", submission_url: "https://producthunt.com", live_url: "", link_rel: "", status: "Needs Human Action", notes: "OAuth needed" },
      ],
    });
    assert.match(html, /Acme &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /Launch Readiness: 85\/100/);
    assert.match(html, /Needs Quick Human Action/);
    assert.match(html, /SaaSHub/);
    assert.equal(escapeHtml("<img src=x>"), "&lt;img src=x&gt;");
  });
});

describe("v2 mcp-server.mjs", () => {
  test("handles MCP JSON-RPC initialize, tools/list, and stateful campaign tool calls", async () => {
    const initRes = await handleJsonRpcMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
    assert.equal(initRes.result.serverInfo.name, "submit-everywhere");

    const listRes = await handleJsonRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.equal(listRes.result.tools.length, 8);

    const tmpDir = makeTempDir("se-mcp-");
    try {
      const addRes = await handleJsonRpcMessage({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "add_discovered_targets",
          arguments: {
            workDir: tmpDir,
            targets: [
              { name: "NicheDir One", url: "https://nichedir1.example/submit", wave: 1, category: "niche" },
              { name: "NicheDir Two", url: "https://nichedir2.example/submit", wave: 2, category: "niche" },
            ],
          },
        },
      });
      assert.equal(addRes.result.isError, false);
      assert.equal(JSON.parse(addRes.result.content[0].text).added, 2);

      const waveRes = await handleJsonRpcMessage({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "next_wave", arguments: { workDir: tmpDir, batchSize: 1 } },
      });
      const waveData = JSON.parse(waveRes.result.content[0].text);
      assert.equal(waveData.remainingTotal, 2);
      assert.equal(waveData.batch[0].site_name, "NicheDir One");

      const recRes = await handleJsonRpcMessage({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "record_submission",
          arguments: {
            workDir: tmpDir,
            site_name: "NicheDir One",
            status: "Live",
            live_url: "https://nichedir1.example/acme",
            link_rel: "unqualified",
          },
        },
      });
      assert.equal(recRes.result.isError, false);

      const statRes = await handleJsonRpcMessage({
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: { name: "get_campaign_status", arguments: { workDir: tmpDir } },
      });
      const stats = JSON.parse(statRes.result.content[0].text);
      assert.equal(stats.live, 1);
      assert.equal(stats.unqualifiedDofollow, 1);
      assert.equal(stats.notStarted, 1);
      assert.ok(fs.existsSync(path.join(tmpDir, "report.html")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("v2 agentmail.mjs & runner.mjs", () => {
  test("extracts OTP codes and magic verification links while ignoring unsubscribe URLs", () => {
    const out = extractVerificationArtifacts({
      subject: "Verify your SaaSHub account",
      text: "Your verification code is 482913.",
      html: `<a href="https://saashub.com/unsubscribe">Unsub</a>
             <a href="https://saashub.com/auth/verify?token=abc123">Confirm Email</a>`,
    });
    assert.equal(out.otp, "482913");
    assert.equal(out.verificationUrl, "https://saashub.com/auth/verify?token=abc123");
  });

  test("AgentMailClient creates/reuses inbox via mocked fetch", async () => {
    const client = new AgentMailClient({
      apiKey: "test-key",
      fetchImpl: async (url) => ({
        ok: true,
        status: 200,
        text: async () =>
          url.endsWith("/inboxes")
            ? JSON.stringify({ inboxes: [{ inbox_id: "launches@agentmail.to", email: "launches@agentmail.to" }] })
            : JSON.stringify({ messages: [] }),
      }),
    });
    const inbox = await client.createOrReuseInbox({ username: "launches" });
    assert.equal(inbox.email, "launches@agentmail.to");
    assert.equal(inbox.reused, true);
  });

  test("runner detects CAPTCHA/Stripe/OAuth blockers, maps form fields, and plans dry-run cleanly", async () => {
    assert.equal(detectPageBlockers({ html: '<div class="g-recaptcha"></div>' }).status, "Needs Human Action");
    assert.equal(detectPageBlockers({ url: "https://checkout.stripe.com/pay/cs_123" }).status, "Paid Only");
    assert.equal(detectPageBlockers({ text: "Continue with GitHub", html: "<button>GH</button>" }).status, "Needs Human Action");
    assert.equal(detectPageBlockers({ html: '<input type="email" name="email">' }).blocked, false);

    const brief = {
      productName: "Traqt",
      url: "https://traqt.app",
      category: "Mobile App Marketing",
      copy: { tagline40: "AI App Growth", oneLiner60: "AI App Growth OS", short160: "Grow iOS and Android apps.", full500: "Full description." },
    };
    assert.equal(mapFieldValueHeuristically({ type: "email", name: "contact" }, brief, "launches@agentmail.to"), "launches@agentmail.to");
    assert.equal(mapFieldValueHeuristically({ type: "url", name: "website" }, brief, "launches@agentmail.to"), "https://traqt.app");
    assert.equal(mapFieldValueHeuristically({ tag: "textarea", name: "description" }, brief, "launches@agentmail.to"), "Full description.");

    const tmpDir = makeTempDir("se-run-");
    try {
      fs.writeFileSync(path.join(tmpDir, "product-brief.json"), JSON.stringify(brief));
      fs.writeFileSync(
        path.join(tmpDir, "backlink-tracker.csv"),
        "site_name,wave,category,submission_url,live_url,link_rel,status,verified_at,notes\nFutureTools,1,ai,https://futuretools.io/submit,,,Not Started,,test\n",
      );
      const dry = await runAutonomousWave({ workDir: tmpDir, wave: 1, limit: 5, dryRun: true, onLog: () => {} });
      assert.equal(dry.dryRun, true);
      assert.equal(dry.processed, 1);
      assert.equal(dry.results[0].site, "FutureTools");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
