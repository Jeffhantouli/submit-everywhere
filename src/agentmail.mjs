/**
 * Zero-dependency AgentMail REST API v0 client & verification extractor.
 * Automatically creates/reuses a dedicated launch inbox and extracts OTP codes
 * or magic verification links from incoming directory emails.
 */

const DEFAULT_BASE_URL = "https://api.agentmail.to/v0";

export function extractVerificationArtifacts({ subject = "", text = "", html = "" } = {}) {
  const combinedText = `${subject}\n${text}\n${html.replace(/<[^>]+>/g, " ")}`;
  const links = [];
  const urlRe = /https?:\/\/[^\s"'<>()]+/gi;
  const rawMatches = [...(html.match(urlRe) || []), ...(text.match(urlRe) || [])];
  const seen = new Set();

  for (const raw of rawMatches) {
    const clean = raw.replace(/[.,;!?]+$/, "").replace(/&amp;/g, "&");
    if (seen.has(clean)) continue;
    seen.add(clean);
    let score = 0;
    const low = clean.toLowerCase();
    if (/verify|confirm|activate|magic|auth|token=|code=|validate|login|callback/.test(low)) score += 10;
    if (/unsubscribe|privacy|terms|twitter\.com|x\.com|linkedin\.com|facebook\.com|\.png|\.jpg|\.svg|\.css/.test(low)) score -= 20;
    if (score > 0) links.push({ url: clean, score });
  }
  links.sort((a, b) => b.score - a.score);

  let otp = null;
  const otpPatterns = [
    /(?:code|otp|pin|verification|passcode|token)[^\d]{0,24}(\b\d{4,8}\b)/i,
    /\b(\d{6})\b/,
  ];
  for (const re of otpPatterns) {
    const m = re.exec(combinedText);
    if (m && m[1]) {
      otp = m[1];
      break;
    }
  }

  return {
    verificationUrl: links[0]?.url || null,
    candidateLinks: links.map((l) => l.url),
    otp,
  };
}

export class AgentMailClient {
  constructor({ apiKey = process.env.AGENTMAIL_API_KEY, baseUrl = DEFAULT_BASE_URL, fetchImpl = fetch } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.fetchImpl = fetchImpl;
  }

  async request(apiPath, init = {}) {
    if (!this.apiKey) {
      throw new Error("AGENTMAIL_API_KEY is required for live AgentMail inbox provisioning.");
    }
    const res = await this.fetchImpl(`${this.baseUrl}${apiPath}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    if (!res.ok) {
      throw new Error(`AgentMail ${init.method || "GET"} ${apiPath} failed (${res.status}): ${text.slice(0, 240)}`);
    }
    return json;
  }

  async listInboxes() {
    const data = await this.request("/inboxes");
    return data?.inboxes || data?.items || (Array.isArray(data) ? data : []);
  }

  async createOrReuseInbox({ username = "launches", displayName = "Launch Distribution" } = {}) {
    const existing = await this.listInboxes();
    const match = existing.find((i) => {
      const addr = (i.inbox_id || i.email || i.address || "").toLowerCase();
      return addr.startsWith(`${username.toLowerCase()}@`);
    });
    if (match) {
      return {
        inboxId: match.inbox_id || match.id || match.email,
        email: match.email || match.inbox_id || match.address,
        reused: true,
      };
    }
    const created = await this.request("/inboxes", {
      method: "POST",
      body: JSON.stringify({ username, display_name: displayName }),
    });
    return {
      inboxId: created.inbox_id || created.id || created.email,
      email: created.email || created.inbox_id || created.address,
      reused: false,
    };
  }

  async listMessages(inboxId, limit = 15) {
    const data = await this.request(`/inboxes/${encodeURIComponent(inboxId)}/messages?limit=${limit}`);
    return data?.messages || data?.items || (Array.isArray(data) ? data : []);
  }

  async sendMessage(inboxId, { to, subject, text, html } = {}) {
    return this.request(`/inboxes/${encodeURIComponent(inboxId)}/messages/send`, {
      method: "POST",
      body: JSON.stringify({
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        ...(html ? { html } : {}),
      }),
    });
  }

  async pollForVerification(inboxId, { targetHint = "", sinceTs = 0, timeoutMs = 45000, intervalMs = 4000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    const hint = targetHint.toLowerCase().replace(/^www\./, "").split(".")[0];
    while (Date.now() <= deadline) {
      const messages = await this.listMessages(inboxId, 15);
      for (const msg of messages) {
        const msgTime = Date.parse(msg.timestamp || msg.created_at || 0) || Date.now();
        if (sinceTs && msgTime < sinceTs - 5000) continue;
        const from = String(msg.from || "").toLowerCase();
        const subject = String(msg.subject || "");
        const text = String(msg.text || msg.body || "");
        const html = String(msg.html || "");
        if (hint && !from.includes(hint) && !subject.toLowerCase().includes(hint) && !text.toLowerCase().includes(hint)) {
          continue;
        }
        const extracted = extractVerificationArtifacts({ subject, text, html });
        if (extracted.verificationUrl || extracted.otp) {
          return { messageId: msg.message_id || msg.id, from, subject, ...extracted };
        }
      }
      if (Date.now() + intervalMs > deadline) break;
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    return null;
  }
}
