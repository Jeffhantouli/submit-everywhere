/**
 * Autonomous Playwright + AgentMail + optional LLM directory submission runner.
 * Zero mandatory runtime dependencies: dynamically imports "playwright" only when
 * running live browser automation (dry-run works out of the box with zero installs).
 */
import fs from "node:fs";
import path from "node:path";
import { parseCsv, serializeCsv } from "../scripts/verify-links.mjs";
import { AgentMailClient } from "./agentmail.mjs";
import { generateDashboardFile } from "./dashboard.mjs";

export function detectPageBlockers({ html = "", text = "", url = "" } = {}) {
  const lowHtml = html.toLowerCase();
  const lowText = text.toLowerCase();
  if (/g-recaptcha|hcaptcha|cf-turnstile|challenges\.cloudflare\.com/.test(lowHtml)) {
    return { blocked: true, status: "Needs Human Action", reason: "CAPTCHA challenge detected" };
  }
  if (/checkout\.stripe\.com|buy\.stripe\.com|lemonsqueezy\.com|paddle\.com/.test(url.toLowerCase()) ||
      (/\b(credit card|card number|cvc|pay now|checkout)\b/.test(lowText) && /\$\d+/.test(lowText) && !/\bfree\b/.test(lowText))) {
    return { blocked: true, status: "Paid Only", reason: "Paid checkout required" };
  }
  if (/continue with (github|google|twitter|x)\b|sign in with (github|x|twitter)/i.test(text) &&
      !/<input[^>]+type=["']email["']/i.test(html)) {
    return { blocked: true, status: "Needs Human Action", reason: "Personal OAuth login required (no email signup)" };
  }
  return { blocked: false, status: null, reason: null };
}

export function mapFieldValueHeuristically(field, brief, email) {
  const sig = `${field.name || ""} ${field.id || ""} ${field.label || ""} ${field.placeholder || ""}`.toLowerCase();
  const type = (field.type || "text").toLowerCase();
  const copy = brief.copy || {};

  if (type === "email" || /\b(e-?mail|contact_email|your_email)\b/.test(sig)) return email;
  if (type === "url" || /\b(url|website|homepage|link|domain|site)\b/.test(sig)) return brief.url;
  if (/\b(tagline|headline|short_title|slogan|one[- ]?liner)\b/.test(sig)) {
    return field.maxLength && field.maxLength <= 45 ? copy.tagline40 : copy.oneLiner60 || brief.productName;
  }
  if (/\b(short|summary|excerpt|pitch|intro)\b/.test(sig)) return copy.short160 || brief.copy?.full500;
  if (field.tag === "textarea" || /\b(desc|description|about|details|overview|bio)\b/.test(sig)) {
    if (field.maxLength && field.maxLength <= 180) return copy.short160;
    return copy.full500 || copy.short160;
  }
  if (/\b(category|niche|industry|topic|tags?)\b/.test(sig)) return brief.category || "SaaS";
  if (/\b(product|tool|app|startup|company|project|title|name)\b/.test(sig)) return brief.productName;
  return null;
}

async function mapFieldsWithOptionalLlm(fields, brief, email) {
  const openaiKey = process.env.OPENAI_API_KEY;
  if (!openaiKey || fields.length === 0) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.SUBMIT_EVERYWHERE_MODEL || "gpt-4.1-mini",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Map HTML form fields to values for a product directory submission. Return JSON {\"values\": {\"<fieldKey>\": \"<string>\"}}. Only include fields you are confident about. Respect maxLength.",
          },
          {
            role: "user",
            content: JSON.stringify({ email, product: brief.productName, url: brief.url, category: brief.category, copy: brief.copy, fields }),
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
    return parsed.values || null;
  } catch {
    return null;
  }
}

export async function runAutonomousWave({
  workDir = ".submit-everywhere",
  wave = null,
  limit = 10,
  headless = true,
  dryRun = false,
  inboxUsername = "launches",
  emailOverride = "",
  onLog = (msg) => process.stdout.write(`${msg}\n`),
} = {}) {
  const csvPath = path.join(workDir, "backlink-tracker.csv");
  const briefJsonPath = path.join(workDir, "product-brief.json");
  const reportHtmlPath = path.join(workDir, "report.html");
  const proofDir = path.join(workDir, "proof");

  if (!fs.existsSync(csvPath) || !fs.existsSync(briefJsonPath)) {
    throw new Error(`Missing campaign files in ${workDir}. Run "submit-everywhere init <url>" first.`);
  }

  const brief = JSON.parse(fs.readFileSync(briefJsonPath, "utf8"));
  const { headers, records } = parseCsv(fs.readFileSync(csvPath, "utf8"));

  const queue = records
    .filter((r) => {
      const pending = /^(not started|)$/i.test((r.status || "").trim());
      const waveOk = !wave || Number(r.wave) === Number(wave);
      return pending && waveOk && /^https?:\/\//i.test(r.submission_url || "");
    })
    .slice(0, limit);

  if (queue.length === 0) {
    onLog("No unsubmitted targets match the current filter.");
    return { processed: 0, results: [], inboxEmail: emailOverride || null };
  }

  let inbox = { email: emailOverride || `launches@dry-run.agentmail.to`, inboxId: null };
  let mailClient = null;

  if (!dryRun) {
    if (process.env.AGENTMAIL_API_KEY) {
      mailClient = new AgentMailClient();
      inbox = await mailClient.createOrReuseInbox({
        username: inboxUsername,
        displayName: `${brief.productName} Launches`,
      });
      onLog(`AgentMail inbox ready: ${inbox.email} (${inbox.reused ? "reused" : "created"})`);
    } else if (!emailOverride) {
      throw new Error(
        "Set AGENTMAIL_API_KEY (recommended for automatic email verification) or pass --email you@domain.com, or test with --dry-run.",
      );
    }
  }

  if (dryRun) {
    const results = queue.map((r) => ({
      site: r.site_name,
      wave: r.wave,
      url: r.submission_url,
      action: "dry-run-planned",
      inboxEmail: inbox.email,
    }));
    onLog(`Dry-run planned ${results.length} submissions using ${inbox.email}:`);
    for (const item of results) onLog(`  [W${item.wave}] ${item.site} -> ${item.url}`);
    return { processed: results.length, results, inboxEmail: inbox.email, dryRun: true };
  }

  let playwright;
  try {
    playwright = await import("playwright");
  } catch {
    throw new Error(
      "Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium\n(Or use `submit-everywhere mcp` with your AI agent's built-in browser.)",
    );
  }

  fs.mkdirSync(proofDir, { recursive: true });
  const browser = await playwright.chromium.launch({ headless });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const results = [];

  try {
    for (const row of queue) {
      const startedAt = Date.now();
      const page = await context.newPage();
      const slug = (row.site_name || "site").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
      onLog(`\n→ [W${row.wave}] Opening ${row.site_name} (${row.submission_url})`);

      try {
        await page.goto(row.submission_url, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForTimeout(1500);

        const html = await page.content();
        const bodyText = await page.evaluate(() => document.body?.innerText || "");
        const blocker = detectPageBlockers({ html, text: bodyText, url: page.url() });

        if (blocker.blocked) {
          row.status = blocker.status;
          row.notes = `${blocker.reason} | ${row.notes || ""}`.trim();
          await page.screenshot({ path: path.join(proofDir, `${slug}-blocked.png`) });
          onLog(`  ↳ ${blocker.status}: ${blocker.reason}`);
          results.push({ site: row.site_name, status: row.status, reason: blocker.reason });
          continue;
        }

        const fields = await page.evaluate(() => {
          const els = [...document.querySelectorAll("input, textarea, select")];
          return els
            .filter((el) => {
              const t = (el.getAttribute("type") || "").toLowerCase();
              const style = window.getComputedStyle(el);
              return !["hidden", "submit", "button", "checkbox", "radio", "file"].includes(t) &&
                style.display !== "none" && style.visibility !== "hidden";
            })
            .map((el, idx) => {
              const id = el.getAttribute("id") || "";
              const label = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.innerText?.trim() || "" : "";
              return {
                key: id || el.getAttribute("name") || `field_${idx}`,
                index: idx,
                tag: el.tagName.toLowerCase(),
                type: el.getAttribute("type") || "text",
                name: el.getAttribute("name") || "",
                id,
                placeholder: el.getAttribute("placeholder") || "",
                label,
                maxLength: el.maxLength > 0 ? el.maxLength : null,
              };
            });
        });

        if (fields.length === 0) {
          row.status = "Needs Human Action";
          row.notes = `No direct submission form found on landing page | ${row.notes || ""}`.trim();
          onLog("  ↳ Needs Human Action: no direct form found on page");
          results.push({ site: row.site_name, status: row.status, reason: "no-form" });
          continue;
        }

        const llmValues = await mapFieldsWithOptionalLlm(fields, brief, inbox.email);
        let filledCount = 0;

        for (const f of fields) {
          const val = (llmValues && llmValues[f.key]) || mapFieldValueHeuristically(f, brief, inbox.email);
          if (!val) continue;
          const selector = f.id
            ? `#${f.id.replace(/([^\w-])/g, "\\$1")}`
            : f.name
              ? `${f.tag}[name="${f.name.replace(/"/g, '\\"')}"]`
              : null;
          if (!selector) continue;
          try {
            if (f.tag === "select") continue;
            await page.locator(selector).first().fill(String(val), { timeout: 3000 });
            filledCount++;
          } catch {}
        }

        // Upload local logo/OG asset if file input exists
        const localLogo = brief.assets?.local?.ogImage || brief.assets?.local?.favicon;
        if (localLogo && fs.existsSync(localLogo)) {
          const fileInputs = page.locator('input[type="file"]');
          if ((await fileInputs.count()) > 0) {
            try {
              await fileInputs.first().setInputFiles(localLogo);
            } catch {}
          }
        }

        if (filledCount === 0) {
          row.status = "Needs Human Action";
          row.notes = `Could not map form fields automatically | ${row.notes || ""}`.trim();
          results.push({ site: row.site_name, status: row.status, reason: "unmapped-fields" });
          continue;
        }

        // Click submit button
        const submitBtn = page.locator('button[type="submit"], input[type="submit"], button:has-text("Submit"), button:has-text("Add"), button:has-text("Send")').first();
        if ((await submitBtn.count()) > 0) {
          await submitBtn.click({ timeout: 5000 }).catch(() => {});
          await page.waitForTimeout(2500);
        }

        await page.screenshot({ path: path.join(proofDir, `${slug}-submitted.png`) });
        row.status = "Pending Review";
        row.verified_at = new Date().toISOString().slice(0, 10);
        row.notes = `Submitted via ${inbox.email} (${filledCount} fields filled) | proof/${slug}-submitted.png`;

        // Auto-poll AgentMail for verification link / OTP
        if (mailClient && inbox.inboxId) {
          const domainHint = new URL(row.submission_url).hostname;
          const mailHit = await mailClient.pollForVerification(inbox.inboxId, {
            targetHint: domainHint,
            sinceTs: startedAt,
            timeoutMs: 20000,
            intervalMs: 4000,
          });
          if (mailHit?.verificationUrl) {
            onLog(`  ↳ AgentMail verification link received! Opening...`);
            await page.goto(mailHit.verificationUrl, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
            await page.waitForTimeout(1500);
            await page.screenshot({ path: path.join(proofDir, `${slug}-verified.png`) });
            row.notes += " | email-verified";
          } else if (mailHit?.otp) {
            onLog(`  ↳ AgentMail OTP received: ${mailHit.otp}`);
            row.notes += ` | otp:${mailHit.otp}`;
          }
        }

        onLog(`  ↳ ${row.status} (${filledCount} fields filled)`);
        results.push({ site: row.site_name, status: row.status, filledCount });
      } catch (err) {
        row.status = "Needs Human Action";
        row.notes = `Runner error: ${err.message.slice(0, 120)}`;
        onLog(`  ↳ Error -> Needs Human Action: ${err.message.slice(0, 100)}`);
        results.push({ site: row.site_name, status: row.status, error: err.message });
      } finally {
        await page.close();
        // Save tracker atomically after every single directory so progress is crash-proof
        fs.writeFileSync(csvPath, serializeCsv(headers, records), "utf8");
      }
    }
  } finally {
    await browser.close();
  }

  generateDashboardFile({ csvPath, briefJsonPath, outHtmlPath: reportHtmlPath });
  onLog(`\nDashboard refreshed: ${reportHtmlPath}`);
  return { processed: results.length, results, inboxEmail: inbox.email, reportHtmlPath };
}
