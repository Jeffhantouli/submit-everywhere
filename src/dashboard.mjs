/**
 * Zero-dependency self-contained HTML Mission Control Dashboard generator.
 * Produces a single offline-ready report.html with live search, wave/status filters,
 * readiness audit scorecard, verified HTML anchor proof, and 1-click Human Action links.
 */
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../scripts/verify-links.mjs";

export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(url = "") {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? escapeHtml(s) : "";
}

export function renderMissionControlHtml({ records = [], brief = null } = {}) {
  const productName = brief?.productName || "Launch Campaign";
  const siteUrl = brief?.url || "";
  const domain = brief?.domain || "";
  const readiness = brief?.readiness || null;

  const total = records.length;
  const live = records.filter((r) => (r.status || "").toLowerCase() === "live");
  const unqualified = live.filter((r) => (r.link_rel || "").toLowerCase() === "unqualified");
  const qualified = live.filter((r) => /nofollow|ugc|sponsored/i.test(r.link_rel || ""));
  const pending = records.filter((r) => /pending|outreach/i.test(r.status || ""));
  const human = records.filter((r) => /human/i.test(r.status || ""));
  const paid = records.filter((r) => /paid/i.test(r.status || ""));
  const completed = total - records.filter((r) => /^(not started|)$/i.test((r.status || "").trim())).length;
  const progressPct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const waves = [1, 2, 3, 4].map((w) => {
    const items = records.filter((r) => Number(r.wave) === w);
    const done = items.filter((r) => !/^(not started|)$/i.test((r.status || "").trim())).length;
    const liveW = items.filter((r) => (r.status || "").toLowerCase() === "live").length;
    return { wave: w, total: items.length, done, live: liveW, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
  });

  const rowsJson = JSON.stringify(
    records.map((r) => ({
      site: r.site_name || "",
      wave: String(r.wave || ""),
      category: r.category || "",
      subUrl: safeHref(r.submission_url),
      liveUrl: safeHref(r.live_url),
      rel: r.link_rel || "",
      status: r.status || "Not Started",
      verifiedAt: r.verified_at || "",
      notes: r.notes || "",
    })),
  ).replace(/</g, "\\u003c");

  const readinessHtml = readiness
    ? `
      <section class="panel readiness-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Pre-Submission &amp; AI-Search Audit</p>
            <h2>Launch Readiness: ${readiness.score}/100 <span class="grade-pill grade-${escapeHtml(readiness.grade)}">Grade ${escapeHtml(readiness.grade)}</span></h2>
          </div>
          <span class="muted">Fix failing checks before submitting to boost approval rates &amp; AI citations</span>
        </div>
        <div class="checks-grid">
          ${readiness.checks
            .map(
              (c) => `
            <div class="check-item ${c.passed ? "pass" : "fail"}">
              <span class="check-dot">${c.passed ? "✓" : "!"}</span>
              <div>
                <div class="check-title">${escapeHtml(c.label)}</div>
                <div class="check-detail">${escapeHtml(c.detail)}</div>
                ${c.passed ? "" : `<div class="check-fix">${escapeHtml(c.fix)}</div>`}
              </div>
            </div>`,
            )
            .join("")}
        </div>
      </section>`
    : "";

  const humanActionHtml =
    human.length > 0
      ? `
      <section class="panel action-panel">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Quick Founder Handoff (${human.length})</p>
            <h2>Needs Quick Human Action</h2>
          </div>
          <span class="muted">CAPTCHAs or personal GitHub/X OAuth — open and submit in 30 seconds each</span>
        </div>
        <div class="action-list">
          ${human
            .map(
              (r) => `
            <div class="action-row">
              <div>
                <strong>${escapeHtml(r.site_name)}</strong>
                <span class="tag">Wave ${escapeHtml(r.wave)}</span>
                <div class="muted small">${escapeHtml(r.notes || "Requires manual verification")}</div>
              </div>
              ${safeHref(r.submission_url) ? `<a class="btn-primary" href="${safeHref(r.submission_url)}" target="_blank" rel="noopener noreferrer">Open Form ↗</a>` : ""}
            </div>`,
            )
            .join("")}
        </div>
      </section>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>submit-everywhere — Mission Control (${escapeHtml(productName)})</title>
<style>
  :root {
    --bg: #FAF9F6;
    --surface: #FFFFFF;
    --surface-subtle: #F3F1EC;
    --ink: #141413;
    --muted: #62605B;
    --border: #E5E2DA;
    --accent: #B85A2B;
    --accent-soft: #FBF1EB;
    --green: #1E6B47;
    --green-soft: #EAF5EF;
    --amber: #9A5B13;
    --amber-soft: #FDF4E6;
    --red: #A33128;
    --red-soft: #FCECEB;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--sans);
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1220px; margin: 0 auto; padding: 32px 24px 64px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end;
    gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 20px; margin-bottom: 28px;
  }
  .brand-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
  .brand-mark {
    display: inline-flex; align-items: center; justify-content: center;
    width: 28px; height: 28px; border-radius: 7px; background: var(--ink); color: #fff;
    font-family: var(--mono); font-size: 13px; font-weight: 700;
  }
  .eyebrow {
    font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em;
    text-transform: uppercase; color: var(--muted); margin: 0 0 4px;
  }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.025em; font-weight: 700; }
  h2 { margin: 0; font-size: 18px; letter-spacing: -0.015em; font-weight: 650; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
  .site-link {
    font-family: var(--mono); font-size: 13px; color: var(--accent); text-decoration: none;
    border-bottom: 1px solid rgba(184, 90, 43, 0.35);
  }
  .kpi-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 14px; margin-bottom: 24px;
  }
  .kpi {
    background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
    padding: 18px 18px 16px;
  }
  .kpi-val {
    font-family: var(--mono); font-size: 30px; font-weight: 700;
    letter-spacing: -0.03em; line-height: 1.1; margin: 6px 0 4px;
  }
  .kpi-val.green { color: var(--green); }
  .kpi-val.accent { color: var(--accent); }
  .kpi-val.amber { color: var(--amber); }
  .panel {
    background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
    padding: 20px 22px; margin-bottom: 22px;
  }
  .panel-head {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
    gap: 12px; margin-bottom: 16px;
  }
  .waves-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
  .wave-card {
    background: var(--surface-subtle); border-radius: 10px; padding: 14px 16px;
  }
  .wave-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; margin-bottom: 8px; }
  .bar-bg { height: 7px; background: var(--border); border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; background: var(--accent); border-radius: 99px; transition: width 0.25s ease; }
  .checks-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
  .check-item {
    display: flex; gap: 10px; padding: 12px; border-radius: 10px; border: 1px solid var(--border);
  }
  .check-item.pass { background: var(--green-soft); border-color: rgba(30, 107, 71, 0.2); }
  .check-item.fail { background: var(--amber-soft); border-color: rgba(154, 91, 19, 0.25); }
  .check-dot {
    flex: 0 0 22px; height: 22px; border-radius: 99px; display: inline-flex; align-items: center;
    justify-content: center; font-weight: 700; font-size: 12px;
  }
  .pass .check-dot { background: var(--green); color: #fff; }
  .fail .check-dot { background: var(--amber); color: #fff; }
  .check-title { font-weight: 600; font-size: 13.5px; }
  .check-detail { font-family: var(--mono); font-size: 11.5px; color: var(--muted); word-break: break-word; }
  .check-fix { font-size: 12px; color: var(--ink); margin-top: 4px; }
  .grade-pill {
    display: inline-block; font-family: var(--mono); font-size: 12px; padding: 2px 8px;
    border-radius: 99px; margin-left: 6px; vertical-align: middle;
  }
  .grade-A, .grade-B { background: var(--green-soft); color: var(--green); }
  .grade-C, .grade-D { background: var(--amber-soft); color: var(--amber); }
  .action-list { display: flex; flex-direction: column; gap: 10px; }
  .action-row {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
    gap: 12px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px;
  }
  .btn-primary {
    display: inline-block; background: var(--ink); color: #fff; text-decoration: none;
    padding: 7px 13px; border-radius: 8px; font-size: 13px; font-weight: 600;
  }
  .controls {
    display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px;
  }
  .search-input {
    flex: 1 1 240px; padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px;
    font-size: 14px; background: var(--bg); color: var(--ink);
  }
  .pill {
    border: 1px solid var(--border); background: var(--surface); color: var(--ink);
    padding: 6px 12px; border-radius: 99px; font-size: 12.5px; font-weight: 500; cursor: pointer;
  }
  .pill.active { background: var(--ink); color: #fff; border-color: var(--ink); }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th {
    text-align: left; font-family: var(--mono); font-size: 11px; text-transform: uppercase;
    letter-spacing: 0.06em; color: var(--muted); padding: 10px 10px; border-bottom: 1px solid var(--border);
  }
  td { padding: 11px 10px; border-bottom: 1px solid var(--surface-subtle); vertical-align: top; }
  tr:hover td { background: #FDFCFA; }
  .badge {
    display: inline-block; font-family: var(--mono); font-size: 11px; font-weight: 600;
    padding: 2px 8px; border-radius: 99px; white-space: nowrap;
  }
  .b-live { background: var(--green-soft); color: var(--green); }
  .b-pending { background: var(--amber-soft); color: var(--amber); }
  .b-human { background: var(--accent-soft); color: var(--accent); }
  .b-paid { background: var(--red-soft); color: var(--red); }
  .b-idle { background: var(--surface-subtle); color: var(--muted); }
  .tag {
    display: inline-block; font-family: var(--mono); font-size: 11px; color: var(--muted);
    background: var(--surface-subtle); padding: 1px 6px; border-radius: 5px; margin-left: 6px;
  }
  a.tbl-link { color: var(--accent); text-decoration: none; font-family: var(--mono); font-size: 12px; }
  a.tbl-link:hover { text-decoration: underline; }
  footer { margin-top: 28px; font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <div class="brand-row">
        <span class="brand-mark">SE</span>
        <span class="eyebrow" style="margin:0">submit-everywhere · Mission Control</span>
      </div>
      <h1>${escapeHtml(productName)}</h1>
      ${siteUrl ? `<a class="site-link" href="${safeHref(siteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(siteUrl)}</a>` : ""}
    </div>
    <div class="small muted">
      <div>Overall completion: <strong>${progressPct}%</strong> (${completed}/${total} processed)</div>
      <div>Generated: <span style="font-family:var(--mono)">${escapeHtml(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</span></div>
    </div>
  </header>

  <section class="kpi-grid">
    <div class="kpi"><div class="eyebrow">Total Queue</div><div class="kpi-val">${total}</div><div class="small muted">Curated + discovered</div></div>
    <div class="kpi"><div class="eyebrow">Verified Live</div><div class="kpi-val green">${live.length}</div><div class="small muted">Confirmed public pages</div></div>
    <div class="kpi"><div class="eyebrow">Unqualified Links</div><div class="kpi-val green">${unqualified.length}</div><div class="small muted">Dofollow HTML anchors</div></div>
    <div class="kpi"><div class="eyebrow">Nofollow / UGC</div><div class="kpi-val">${qualified.length}</div><div class="small muted">Citation &amp; traffic links</div></div>
    <div class="kpi"><div class="eyebrow">Pending / Outreach</div><div class="kpi-val amber">${pending.length}</div><div class="small muted">Awaiting approval</div></div>
    <div class="kpi"><div class="eyebrow">Human Action / Paid</div><div class="kpi-val accent">${human.length} / ${paid.length}</div><div class="small muted">Quick manual handoff</div></div>
  </section>

  <section class="panel">
    <div class="panel-head">
      <div><p class="eyebrow">Wave Execution</p><h2>Campaign Progress by Wave</h2></div>
      <span class="muted small">${domain ? `Verifying anchors pointing to ${escapeHtml(domain)}` : "Run submit-everywhere verify to inspect HTML anchors"}</span>
    </div>
    <div class="waves-grid">
      ${waves
        .map(
          (w) => `
        <div class="wave-card">
          <div class="wave-top"><span>Wave ${w.wave}</span><span style="font-family:var(--mono)">${w.done}/${w.total} (${w.pct}%)</span></div>
          <div class="bar-bg"><div class="bar-fill" style="width:${w.pct}%"></div></div>
          <div class="small muted" style="margin-top:6px">${w.live} verified live</div>
        </div>`,
        )
        .join("")}
    </div>
  </section>

  ${readinessHtml}
  ${humanActionHtml}

  <section class="panel">
    <div class="panel-head">
      <div><p class="eyebrow">Live Backlink Ledger</p><h2>All Targets (<span id="shown-count">${total}</span>)</h2></div>
    </div>
    <div class="controls">
      <input id="search" class="search-input" type="search" placeholder="Filter by directory name, category, rel, or notes..." />
      <button class="pill active" data-filter="all">All</button>
      <button class="pill" data-filter="live">Live (${live.length})</button>
      <button class="pill" data-filter="unqualified">Dofollow (${unqualified.length})</button>
      <button class="pill" data-filter="pending">Pending (${pending.length})</button>
      <button class="pill" data-filter="human">Human Action (${human.length})</button>
      <button class="pill" data-filter="not-started">Not Started</button>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Target</th><th>Wave</th><th>Category</th><th>Status</th><th>Anchor Rel</th><th>Links</th><th>Notes</th></tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </section>

  <footer>
    <span>Built with <strong>submit-everywhere</strong> (MIT) — github.com/Jeffhantouli/submit-everywhere</span>
    <span>100% self-contained offline report</span>
  </footer>
</div>
<script>
  const DATA = ${rowsJson};
  let activeFilter = "all";
  const tbody = document.getElementById("rows");
  const countEl = document.getElementById("shown-count");
  const searchEl = document.getElementById("search");

  function esc(s) {
    return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }
  function badgeClass(status) {
    const s = (status || "").toLowerCase();
    if (s === "live") return "b-live";
    if (s.includes("pending") || s.includes("outreach")) return "b-pending";
    if (s.includes("human")) return "b-human";
    if (s.includes("paid")) return "b-paid";
    return "b-idle";
  }
  function render() {
    const q = (searchEl.value || "").trim().toLowerCase();
    const list = DATA.filter((r) => {
      const st = (r.status || "").toLowerCase();
      if (activeFilter === "live" && st !== "live") return false;
      if (activeFilter === "unqualified" && (r.rel || "").toLowerCase() !== "unqualified") return false;
      if (activeFilter === "pending" && !/pending|outreach/.test(st)) return false;
      if (activeFilter === "human" && !st.includes("human")) return false;
      if (activeFilter === "not-started" && st !== "not started" && st !== "") return false;
      if (!q) return true;
      return (r.site + " " + r.category + " " + r.status + " " + r.rel + " " + r.notes).toLowerCase().includes(q);
    });
    countEl.textContent = list.length;
    tbody.innerHTML = list.map((r) => \`
      <tr>
        <td><strong>\${esc(r.site)}</strong></td>
        <td style="font-family:var(--mono)">W\${esc(r.wave)}</td>
        <td class="muted">\${esc(r.category)}</td>
        <td><span class="badge \${badgeClass(r.status)}">\${esc(r.status || "Not Started")}</span></td>
        <td style="font-family:var(--mono);font-size:12px">\${esc(r.rel || "—")}</td>
        <td>
          \${r.liveUrl ? \`<a class="tbl-link" href="\${r.liveUrl}" target="_blank" rel="noopener">Live ↗</a>\` : ""}
          \${r.liveUrl && r.subUrl ? " · " : ""}
          \${r.subUrl ? \`<a class="tbl-link" href="\${r.subUrl}" target="_blank" rel="noopener">Submit ↗</a>\` : ""}
        </td>
        <td class="small muted">\${esc(r.notes)}</td>
      </tr>\`).join("");
  }
  document.querySelectorAll(".pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeFilter = btn.dataset.filter;
      render();
    });
  });
  searchEl.addEventListener("input", render);
  render();
</script>
</body>
</html>`;
}

export function generateDashboardFile({ csvPath, briefJsonPath = null, outHtmlPath }) {
  const { records } = fs.existsSync(csvPath) ? parseCsv(fs.readFileSync(csvPath, "utf8")) : { records: [] };
  let brief = null;
  if (briefJsonPath && fs.existsSync(briefJsonPath)) {
    try {
      brief = JSON.parse(fs.readFileSync(briefJsonPath, "utf8"));
    } catch {}
  }
  const html = renderMissionControlHtml({ records, brief });
  fs.mkdirSync(path.dirname(outHtmlPath), { recursive: true });
  fs.writeFileSync(outHtmlPath, html, "utf8");
  return { outHtmlPath, totalRecords: records.length };
}
