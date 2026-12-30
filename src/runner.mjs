/**
 * Multi-step Autonomous Playwright + AgentMail + optional LLM directory submission runner.
 * Handles: Landing Page -> Click "Submit / Sign Up" CTA -> Account Registration (per-site
 * credentials saved in .submit-everywhere/credentials.json mode 0600) -> AgentMail OTP /
 * Magic Link Verification -> Multi-Step Submission Form + Logo/OG Asset Upload -> Proof Screenshot.
 */
import crypto from "node:crypto";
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
  if (
    /checkout\.stripe\.com|buy\.stripe\.com|lemonsqueezy\.com|paddle\.com/.test(url.toLowerCase()) ||
    (/\b(credit card|card number|cvc|pay now|checkout)\b/.test(lowText) && /\$\d+/.test(lowText) && !/\bfree\b/.test(lowText))
  ) {
    return { blocked: true, status: "Paid Only", reason: "Paid checkout required" };
  }
  if (
    /continue with (github|google|twitter|x)\b|sign in with (github|x|twitter)/i.test(text) &&
    !/<input[^>]+type=["']email["']/i.test(html)
  ) {
    return { blocked: true, status: "Needs Human Action", reason: "Personal OAuth login required (no email signup)" };
  }
  return { blocked: false, status: null, reason: null };
}

export function classifyFormStep(fields = []) {
  const sigOf = (f) => `${f.name || ""} ${f.id || ""} ${f.label || ""} ${f.placeholder || ""}`.replace(/[_-]+/g, " ");
  const hasPassword = fields.some((f) => (f.type || "").toLowerCase() === "password");
  const hasEmail = fields.some(
    (f) => (f.type || "").toLowerCase() === "email" || /\b(e\s?mail)\b/i.test(sigOf(f)),
  );
  const hasOtp = fields.some((f) => /\b(otp|code|pin|verify|verification|token)\b/i.test(sigOf(f)));
  const hasUrlOrDesc = fields.some(
    (f) =>
      f.tag === "textarea" ||
      (f.type || "").toLowerCase() === "url" ||
      /\b(url|website|homepage|description|tagline|product|tool|startup)\b/i.test(sigOf(f)),
  );

  if (hasOtp && !hasUrlOrDesc && !hasPassword) return "otp";
  if (hasPassword && hasEmail && !hasUrlOrDesc) return "auth_signup";
  if (hasUrlOrDesc) return "submission";
  if (hasEmail && fields.length <= 2) return "email_gate";
  return fields.length > 0 ? "unknown_form" : "no_form";
}

export function generateSitePassword() {
  return `${crypto.randomBytes(10).toString("base64url")}Aa9!`;
}

export function saveCredentialRecord(workDir, entry) {
  const credPath = path.join(workDir, "credentials.json");
  const gitignorePath = path.join(workDir, ".gitignore");
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, "credentials.json\nproof/\n", "utf8");
  }
  let list = [];
  if (fs.existsSync(credPath)) {
    try { list = JSON.parse(fs.readFileSync(credPath, "utf8")); } catch {}
  }
  const filtered = list.filter((c) => c.site !== entry.site);
  filtered.push({ ...entry, savedAt: new Date().toISOString() });
  fs.writeFileSync(credPath, `${JSON.stringify(filtered, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  return credPath;
}

export function mapFieldValueHeuristically(field, brief, email, password = "") {
  const sig = `${field.name || ""} ${field.id || ""} ${field.label || ""} ${field.placeholder || ""}`.toLowerCase();
  const type = (field.type || "text").toLowerCase();
  const copy = brief.copy || {};

  if (type === "password" || /\b(password|passwd|confirm_password)\b/.test(sig)) return password || null;
  if (type === "email" || /\b(e-?mail|contact_email|your_email)\b/.test(sig)) return email;
  if (type === "url" || /\b(url|website|homepage|link|domain|site)\b/.test(sig)) return brief.url;
  if (/\b(tagline|headline|short_title|slogan|one[- ]?liner)\b/.test(sig)) {
    return field.maxLength && field.maxLength <= 45 ? copy.tagline40 : copy.oneLiner60 || brief.productName;
  }
  if (/\b(short|summary|excerpt|pitch|intro)\b/.test(sig)) return copy.short160 || copy.full500;
  if (field.tag === "textarea" || /\b(desc|description|about|details|overview|bio)\b/.test(sig)) {
    if (field.maxLength && field.maxLength <= 180) return copy.short160;
    return copy.full500 || copy.short160;
  }
  if (/\b(category|niche|industry|topic|tags?)\b/.test(sig)) return brief.category || "SaaS";
  if (/\b(username|handle)\b/.test(sig)) return (brief.productName || "founder").toLowerCase().replace(/[^a-z0-9]/g, "") + "hq";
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
              "Map HTML form fields to values for a product directory submission. Return JSON {\"values\": {\"<fieldKey>\": \"<string>\"}}. Only include confident fields. Respect maxLength.",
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

async function inspectVisibleFields(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll("input, textarea, select")];
    return els
      .filter((el) => {
        const t = (el.getAttribute("type") || "").toLowerCase();
        const style = window.getComputedStyle(el);
        return (
          !["hidden", "submit", "button", "checkbox", "radio", "file"].includes(t) &&
          style.display !== "none" &&
          style.visibility !== "hidden"
        );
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
}

async function tryNavigateToSubmitOrSignup(page) {
  const ctaLocator = page
    .locator(
      'a:has-text("Submit"), a:has-text("Add a tool"), a:has-text("Add tool"), a:has-text("List your"), a:has-text("Get listed"), a:has-text("Sign up"), a:has-text("Register"), button:has-text("Submit"), button:has-text("Sign up"), button:has-text("Add tool")',
    )
    .first();
  if ((await ctaLocator.count()) > 0) {
    try {
      await ctaLocator.click({ timeout: 5000 });
      await page.waitForTimeout(2000);
      return true;
    } catch {}
  }
  return false;
}

async function fillFieldsOnPage(page, fields, brief, email, password, useLlm = true) {
  const llmValues = useLlm ? await mapFieldsWithOptionalLlm(fields, brief, email) : null;
  let filled = 0;
  for (const f of fields) {
    const val = (llmValues && llmValues[f.key]) || mapFieldValueHeuristically(f, brief, email, password);
    if (!val || f.tag === "select") continue;
    const selector = f.id
      ? `#${f.id.replace(/([^\w-])/g, "\\$1")}`
      : f.name
        ? `${f.tag}[name="${f.name.replace(/"/g, '\\"')}"]`
        : null;
    if (!selector) continue;
    try {
      await page.locator(selector).first().fill(String(val), { timeout: 3000 });
      filled++;
    } catch {}
  }
  return filled;
}

async function clickPrimaryAction(page) {
  const btn = page
    .locator(
      'button[type="submit"], input[type="submit"], button:has-text("Submit"), button:has-text("Continue"), button:has-text("Next"), button:has-text("Sign up"), button:has-text("Create account"), button:has-text("Verify"), button:has-text("Add")',
    )
    .first();
  if ((await btn.count()) > 0) {
    await btn.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(2500);
    return true;
  }
  return false;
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

  let inbox = { email: emailOverride || "launches@dry-run.agentmail.to", inboxId: null };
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
    onLog(`Dry-run planned ${results.length} multi-step submissions using ${inbox.email}:`);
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
      const sitePassword = generateSitePassword();
      const trace = [];
      onLog(`\n→ [W${row.wave}] Opening ${row.site_name} (${row.submission_url})`);

      try {
        await page.goto(row.submission_url, { waitUntil: "domcontentloaded", timeout: 25000 });
        await page.waitForTimeout(1500);

        let submitted = false;
        let blockedResult = null;

        // Multi-step observe -> navigate -> signup/verify -> submit loop (up to 4 hops)
        for (let step = 0; step < 4; step++) {
          const html = await page.content();
          const bodyText = await page.evaluate(() => document.body?.innerText || "");
          const blocker = detectPageBlockers({ html, text: bodyText, url: page.url() });
          if (blocker.blocked) {
            blockedResult = blocker;
            break;
          }

          const fields = await inspectVisibleFields(page);
          const stepType = classifyFormStep(fields);
          trace.push(`s${step + 1}:${stepType}(${fields.length})`);

          if (stepType === "no_form") {
            const navigated = await tryNavigateToSubmitOrSignup(page);
            if (!navigated) break;
            continue;
          }

          if (stepType === "auth_signup" || stepType === "email_gate") {
            const filled = await fillFieldsOnPage(page, fields, brief, inbox.email, sitePassword, false);
            if (filled === 0) break;
            saveCredentialRecord(workDir, {
              site: row.site_name,
              url: page.url(),
              email: inbox.email,
              password: sitePassword,
            });
            await clickPrimaryAction(page);
            onLog(`  ↳ Signed up / passed email gate (${filled} fields), polling AgentMail...`);

            if (mailClient && inbox.inboxId) {
              const domainHint = new URL(row.submission_url).hostname;
              const mailHit = await mailClient.pollForVerification(inbox.inboxId, {
                targetHint: domainHint,
                sinceTs: startedAt,
                timeoutMs: 25000,
                intervalMs: 4000,
              });
              if (mailHit?.verificationUrl) {
                onLog("  ↳ AgentMail magic link received — verifying...");
                await page.goto(mailHit.verificationUrl, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
                await page.waitForTimeout(2000);
                trace.push("email-link-verified");
              } else if (mailHit?.otp) {
                onLog(`  ↳ AgentMail OTP received (${mailHit.otp}) — entering...`);
                const otpInput = page.locator('input[name*="code" i], input[name*="otp" i], input[placeholder*="code" i], input[type="tel"], input[type="number"]').first();
                if ((await otpInput.count()) > 0) {
                  await otpInput.fill(mailHit.otp).catch(() => {});
                  await clickPrimaryAction(page);
                  trace.push("otp-verified");
                }
              }
            }
            continue;
          }

          if (stepType === "submission" || stepType === "unknown_form") {
            const filled = await fillFieldsOnPage(page, fields, brief, inbox.email, sitePassword, true);
            const localLogo = brief.assets?.local?.ogImage || brief.assets?.local?.favicon;
            if (localLogo && fs.existsSync(localLogo)) {
              const fileInputs = page.locator('input[type="file"]');
              if ((await fileInputs.count()) > 0) {
                await fileInputs.first().setInputFiles(localLogo).catch(() => {});
              }
            }
            if (filled === 0) break;
            await clickPrimaryAction(page);
            submitted = true;
            await page.screenshot({ path: path.join(proofDir, `${slug}-submitted.png`) });
            break;
          }
        }

        if (blockedResult) {
          row.status = blockedResult.status;
          row.notes = `${blockedResult.reason} [${trace.join("->")}]`;
          await page.screenshot({ path: path.join(proofDir, `${slug}-blocked.png`) });
          onLog(`  ↳ ${blockedResult.status}: ${blockedResult.reason}`);
          results.push({ site: row.site_name, status: row.status, reason: blockedResult.reason });
          continue;
        }

        if (!submitted) {
          row.status = "Needs Human Action";
          row.notes = `Multi-step runner could not finish form [${trace.join("->")}]`;
          await page.screenshot({ path: path.join(proofDir, `${slug}-manual.png`) });
          onLog(`  ↳ Needs Human Action [${trace.join("->")}]`);
          results.push({ site: row.site_name, status: row.status, trace });
          continue;
        }

        row.status = "Pending Review";
        row.verified_at = new Date().toISOString().slice(0, 10);
        row.notes = `Submitted via ${inbox.email} [${trace.join("->")}] | proof/${slug}-submitted.png`;

        // Final AgentMail sweep for post-submission confirmation links
        if (mailClient && inbox.inboxId) {
          const domainHint = new URL(row.submission_url).hostname;
          const postHit = await mailClient.pollForVerification(inbox.inboxId, {
            targetHint: domainHint,
            sinceTs: startedAt,
            timeoutMs: 15000,
            intervalMs: 4000,
          });
          if (postHit?.verificationUrl) {
            await page.goto(postHit.verificationUrl, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
            await page.screenshot({ path: path.join(proofDir, `${slug}-verified.png`) });
            row.notes += " | post-submit-verified";
          }
        }

        onLog(`  ↳ ${row.status} [${trace.join("->")}]`);
        results.push({ site: row.site_name, status: row.status, trace });
      } catch (err) {
        row.status = "Needs Human Action";
        row.notes = `Runner error: ${err.message.slice(0, 120)}`;
        onLog(`  ↳ Error -> Needs Human Action: ${err.message.slice(0, 100)}`);
        results.push({ site: row.site_name, status: row.status, error: err.message });
      } finally {
        await page.close();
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
