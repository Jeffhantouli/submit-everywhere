/**
 * Zero-dependency self-contained HTML Backlink Report generator.
 * Produces an offline report.html with live search, status filters,
 * site readiness checks, verified HTML anchor proof, and manual-action links.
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
  const productName = brief?.productName || "Backlink Campaign";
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
      <section class="panel">
        <div class="panel-head">
          <h2>Site Readiness (${readiness.score}/100 · Grade ${escapeHtml(readiness.grade)})</h2>
          <span class="muted small">Checks that affect directory approval and AI search indexing</span>
        </div>
        <div class="checks-grid">
          ${readiness.checks
            .map(
              (c) => `
            <div class="check-item">
              <span class="dot ${c.passed ? "dot-pass" : "dot-warn"}"></span>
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
      <section class="panel">
        <div class="panel-head">
          <h2>Needs Manual Action (${human.length})</h2>
          <span class="muted small">Sites requiring a CAPTCHA or personal login</span>
        </div>
        <div class="action-list">
          ${human
            .map(
              (r) => `
            <div class="action-row">
              <div>
                <strong>${escapeHtml(r.site_name)}</strong>
                <span class="meta-tag">Wave ${escapeHtml(r.wave)}</span>
                <div class="muted small">${escapeHtml(r.notes || "Manual submission required")}</div>
              </div>
              ${safeHref(r.submission_url) ? `<a class="btn-primary" href="${safeHref(r.submission_url)}" target="_blank" rel="noopener noreferrer">Open site</a>` : ""}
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
<title>submit-everywhere — ${escapeHtml(productName)}</title>
<style>
  :root {
    --bg: #F9F9F8;
    --surface: #FFFFFF;
    --subtle: #F2F2F0;
    --ink: #161615;
    --secondary: #4E4E4A;
    --muted: #767670;
    --border: rgba(22, 22, 21, 0.09);
    --accent: #181817;
    --green: #1B6B44;
    --green-bg: #ECF6F0;
    --amber: #8F5414;
    --amber-bg: #FBF4EA;
    --red: #9E3028;
    --red-bg: #FCEEEB;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1160px; margin: 0 auto; padding: 32px 24px 64px; }
  header {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
    gap: 16px; border-bottom: 1px solid var(--border); padding-bottom: 20px; margin-bottom: 24px;
  }
  h1 { margin: 0; font-size: 24px; font-weight: 650; letter-spacing: -0.02em; }
  h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
  .muted { color: var(--muted); }
  .small { font-size: 13px; }
  .site-link { color: var(--secondary); text-decoration: none; font-family: var(--mono); font-size: 13px; }
  .site-link:hover { text-decoration: underline; }
  .kpi-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    gap: 12px; margin-bottom: 24px;
  }
  .kpi {
    background: var(--surface); border: 1px solid var(--border); border-radius: 10px;
    padding: 16px 20px;
  }
  .kpi-label { font-size: 12.5px; color: var(--muted); }
  .kpi-val {
    font-family: var(--mono); font-variant-numeric: tabular-nums;
    font-size: 26px; font-weight: 650; letter-spacing: -0.02em; margin: 4px 0 2px;
  }
  .kpi-val.green { color: var(--green); }
  .panel {
    background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
    padding: 20px 24px; margin-bottom: 20px;
  }
  .panel-head {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline;
    gap: 12px; margin-bottom: 16px;
  }
  .waves-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
  .wave-card { background: var(--subtle); border-radius: 8px; padding: 14px 16px; }
  .wave-top { display: flex; justify-content: space-between; font-size: 13px; font-weight: 500; margin-bottom: 8px; }
  .bar-bg { height: 6px; background: rgba(22, 22, 21, 0.1); border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; background: var(--green); border-radius: 99px; }
  .checks-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
  .check-item {
    display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px;
    border: 1px solid var(--border); border-radius: 8px;
  }
  .dot { flex: 0 0 8px; width: 8px; height: 8px; border-radius: 99px; margin-top: 6px; }
  .dot-pass { background: var(--green); }
  .dot-warn { background: var(--amber); }
  .check-title { font-weight: 550; font-size: 13.5px; }
  .check-detail { font-family: var(--mono); font-size: 12px; color: var(--muted); word-break: break-word; }
  .check-fix { font-size: 12.5px; color: var(--secondary); margin-top: 4px; }
  .action-list { display: flex; flex-direction: column; gap: 8px; }
  .action-row {
    display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
    gap: 12px; padding: 12px 16px; border: 1px solid var(--border); border-radius: 8px;
  }
  .btn-primary {
    display: inline-block; background: var(--accent); color: #fff; text-decoration: none;
    padding: 6px 12px; border-radius: 7px; font-size: 13px; font-weight: 500;
  }
  .controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 16px; }
  .search-input {
    flex: 1 1 220px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px;
    font-size: 13.5px; background: var(--bg); color: var(--ink);
  }
  .pill {
    border: 1px solid var(--border); background: var(--surface); color: var(--secondary);
    padding: 6px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 500; cursor: pointer;
  }
  .pill.active { background: var(--ink); color: #fff; border-color: var(--ink); }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th {
    text-align: left; font-size: 12px; font-weight: 550; color: var(--muted);
    padding: 10px 12px; border-bottom: 1px solid var(--border);
  }
  td { padding: 10px 12px; border-bottom: 1px solid var(--subtle); vertical-align: top; }
  tr:hover td { background: var(--bg); }
  .badge {
    display: inline-block; font-size: 12px; font-weight: 500;
    padding: 2px 8px; border-radius: 6px; white-space: nowrap;
  }
  .b-live { background: var(--green-bg); color: var(--green); }
  .b-pending { background: var(--amber-bg); color: var(--amber); }
  .b-human { background: var(--amber-bg); color: var(--amber); }
  .b-paid { background: var(--red-bg); color: var(--red); }
  .b-idle { background: var(--subtle); color: var(--muted); }
  .meta-tag {
    display: inline-block; font-family: var(--mono); font-size: 11.5px; color: var(--muted);
    background: var(--subtle); padding: 1px 6px; border-radius: 4px; margin-left: 6px;
  }
  a.tbl-link { color: var(--ink); text-decoration: underline; text-underline-offset: 2px; font-size: 12.5px; }
  footer { margin-top: 24px; font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>${escapeHtml(productName)}</h1>
      ${siteUrl ? `<a class="site-link" href="${safeHref(siteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(siteUrl)}</a>` : ""}
    </div>
    <div class="small muted">
      ${completed}/${total} processed (${progressPct}%) · Updated <span style="font-family:var(--mono)">${escapeHtml(new Date().toISOString().slice(0, 16).replace("T", " "))} UTC</span>
    </div>
  </header>

  <section class="kpi-grid">
    <div class="kpi"><div class="kpi-label">Total targets</div><div class="kpi-val">${total}</div></div>
    <div class="kpi"><div class="kpi-label">Verified live</div><div class="kpi-val green">${live.length}</div></div>
    <div class="kpi"><div class="kpi-label">Dofollow links</div><div class="kpi-val green">${unqualified.length}</div></div>
    <div class="kpi"><div class="kpi-label">Nofollow / UGC</div><div class="kpi-val">${qualified.length}</div></div>
    <div class="kpi"><div class="kpi-label">Pending review</div><div class="kpi-val">${pending.length}</div></div>
    <div class="kpi"><div class="kpi-label">Manual / Paid</div><div class="kpi-val">${human.length} / ${paid.length}</div></div>
  </section>

  <section class="panel">
    <div class="panel-head">
      <h2>Waves</h2>
      <span class="muted small">${domain ? `Checking links to ${escapeHtml(domain)}` : "Run submit-everywhere verify to check live links"}</span>
    </div>
    <div class="waves-grid">
      ${waves
        .map(
          (w) => `
        <div class="wave-card">
          <div class="wave-top"><span>Wave ${w.wave}</span><span style="font-family:var(--mono)">${w.done}/${w.total} (${w.pct}%)</span></div>
          <div class="bar-bg"><div class="bar-fill" style="width:${w.pct}%"></div></div>
          <div class="small muted" style="margin-top:6px">${w.live} live</div>
        </div>`,
        )
        .join("")}
    </div>
  </section>

  ${readinessHtml}
  ${humanActionHtml}

  <section class="panel">
    <div class="panel-head">
      <h2>Targets (<span id="shown-count">${total}</span>)</h2>
    </div>
    <div class="controls">
      <input id="search" class="search-input" type="search" placeholder="Search" />
      <button class="pill active" data-filter="all">All</button>
      <button class="pill" data-filter="live">Live (${live.length})</button>
      <button class="pill" data-filter="unqualified">Dofollow (${unqualified.length})</button>
      <button class="pill" data-filter="pending">Pending (${pending.length})</button>
      <button class="pill" data-filter="human">Manual (${human.length})</button>
      <button class="pill" data-filter="not-started">Not Started</button>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Site</th><th>Wave</th><th>Category</th><th>Status</th><th>Rel</th><th>Links</th><th>Notes</th></tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </section>

  <footer>
    <span>submit-everywhere</span>
    <span>Offline local report</span>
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
          \${r.liveUrl ? \`<a class="tbl-link" href="\${r.liveUrl}" target="_blank" rel="noopener">Live</a>\` : ""}
          \${r.liveUrl && r.subUrl ? " · " : ""}
          \${r.subUrl ? \`<a class="tbl-link" href="\${r.subUrl}" target="_blank" rel="noopener">Submit</a>\` : ""}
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
