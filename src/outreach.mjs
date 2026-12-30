/**
 * AgentMail Wave 4 Outreach drafter, safe sender, and human-reply tracker.
 * Preview-first by default (requires explicit send=true / --send to dispatch emails).
 */
import fs from "node:fs";
import path from "node:path";
import { AgentMailClient } from "./agentmail.mjs";

export function draftOutreachPitch({ brief, targetName, targetCategory = "newsletter", recipientName = "" } = {}) {
  const product = brief?.productName || "our product";
  const url = brief?.url || "";
  const oneLiner = brief?.copy?.oneLiner60 || brief?.copy?.short160 || "";
  const shortDesc = brief?.copy?.short160 || "";
  const category = brief?.category || "software";

  const greeting = recipientName ? `Hi ${recipientName},` : `Hi ${targetName} team,`;
  const isListicle = /listicle|blog|roundup|best/i.test(targetCategory);

  const subject = isListicle
    ? `${product} for your ${category.toLowerCase()} roundup`
    : `Quick tip for ${targetName}: ${product}`;

  const body = isListicle
    ? [
        greeting,
        "",
        `Saw your ${targetName} coverage on ${category.toLowerCase()} tools and thought ${product} (${url}) could be a useful addition for readers.`,
        "",
        `${shortDesc}`,
        "",
        `Happy to share a free account or demo access if you want to test it firsthand — no worries at all if it is not a fit.`,
        "",
        `Best,`,
        `${product} Team`,
      ].join("\n")
    : [
        greeting,
        "",
        `Sharing a quick launch tip for ${targetName}: we just shipped ${product} (${url}) — ${oneLiner}.`,
        "",
        `${shortDesc}`,
        "",
        `Let me know if you want a quick walkthrough or screenshots for an upcoming issue. Totally fine if not a match.`,
        "",
        `Best,`,
        `${product} Team`,
      ].join("\n");

  return { targetName, targetCategory, subject, body };
}

export function isLikelyHumanReply(msg = {}) {
  const from = String(msg.from || "").toLowerCase();
  const subj = String(msg.subject || "").toLowerCase();
  if (/no-?reply|noreply|mailer-daemon|postmaster|notifications?@|verify@|auth@/.test(from)) return false;
  if (/verify your email|confirm your email|verification code|one-time passcode|otp|reset your password/.test(subj)) {
    return false;
  }
  return Boolean(from);
}

export async function runOutreachCommand({
  workDir = ".submit-everywhere",
  to = "",
  targetName = "",
  targetCategory = "newsletter",
  recipientName = "",
  send = false,
  checkReplies = false,
  inboxUsername = "launches",
  client = null,
} = {}) {
  const briefPath = path.join(workDir, "product-brief.json");
  if (!fs.existsSync(briefPath)) {
    throw new Error(`Missing ${briefPath}. Run "submit-everywhere init <url>" first.`);
  }
  const brief = JSON.parse(fs.readFileSync(briefPath, "utf8"));
  const mailClient = client || new AgentMailClient();

  if (checkReplies) {
    const inbox = await mailClient.createOrReuseInbox({
      username: inboxUsername,
      displayName: `${brief.productName} Launches`,
    });
    const messages = await mailClient.listMessages(inbox.inboxId, 30);
    const replies = messages.filter(isLikelyHumanReply).map((m) => ({
      id: m.message_id || m.id || "",
      from: m.from || "",
      subject: m.subject || "",
      snippet: String(m.text || m.body || "").replace(/\s+/g, " ").trim().slice(0, 220),
      timestamp: m.timestamp || m.created_at || "",
    }));
    const outPath = path.join(workDir, "outreach-replies.json");
    fs.writeFileSync(outPath, `${JSON.stringify({ inbox: inbox.email, checkedAt: new Date().toISOString(), replies }, null, 2)}\n`, "utf8");
    return { mode: "replies", inbox: inbox.email, replyCount: replies.length, replies, outPath };
  }

  if (!targetName) {
    throw new Error("Provide --site \"Newsletter Name\" (and --to editor@domain.com when sending).");
  }

  const pitch = draftOutreachPitch({ brief, targetName, targetCategory, recipientName });
  const draftsPath = path.join(workDir, "outreach-drafts.json");
  let drafts = [];
  if (fs.existsSync(draftsPath)) {
    try { drafts = JSON.parse(fs.readFileSync(draftsPath, "utf8")); } catch {}
  }

  if (!send) {
    const entry = { ...pitch, to: to || null, status: "draft", createdAt: new Date().toISOString() };
    drafts.push(entry);
    fs.writeFileSync(draftsPath, `${JSON.stringify(drafts, null, 2)}\n`, "utf8");
    return { mode: "draft", ...entry, draftsPath };
  }

  if (!to || !to.includes("@")) {
    throw new Error("A valid --to email address is required with --send.");
  }

  const inbox = await mailClient.createOrReuseInbox({
    username: inboxUsername,
    displayName: `${brief.productName} Launches`,
  });
  const sent = await mailClient.sendMessage(inbox.inboxId, {
    to,
    subject: pitch.subject,
    text: pitch.body,
  });

  const entry = {
    ...pitch,
    to,
    from: inbox.email,
    status: "sent",
    messageId: sent?.message_id || sent?.id || null,
    sentAt: new Date().toISOString(),
  };
  drafts.push(entry);
  fs.writeFileSync(draftsPath, `${JSON.stringify(drafts, null, 2)}\n`, "utf8");
  return { mode: "sent", ...entry, draftsPath };
}
