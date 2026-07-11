import nodemailer from "nodemailer";
import { v4 as uuid } from "uuid";
import { db } from "../db/db.js";

let transporterPromise = null;

/**
 * Lazily builds a nodemailer transporter.
 * - If SMTP_HOST is configured in .env, use real SMTP (Gmail app password,
 *   SendGrid, Mailtrap, etc - any free tier works).
 * - Otherwise, auto-create a free Ethereal test account so emails still
 *   "send" in development, with a preview URL logged to the console.
 */
function getTransporter() {
  if (transporterPromise) return transporterPromise;

  transporterPromise = (async () => {
    if (process.env.SMTP_HOST) {
      return nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      });
    }

    const testAccount = await nodemailer.createTestAccount();
    console.log(
      `[email] No SMTP_HOST configured - using Ethereal test inbox (${testAccount.user})`
    );
    return nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
  })();

  return transporterPromise;
}

export async function sendEmail({ toUserId, toAddress, toName, subject, html, type }) {
  try {
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || '"Rent & Flatmate Finder" <no-reply@rentfinder.local>',
      to: `"${toName}" <${toAddress}>`,
      subject,
      html,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    if (previewUrl) console.log(`[email] Preview (${type}): ${previewUrl}`);

    await db.prepare(
      `INSERT INTO email_logs (id, to_user_id, type, subject, preview_url, status) VALUES (?, ?, ?, ?, ?, 'sent')`
    ).run(uuid(), toUserId, type, subject, previewUrl);

    return { ok: true, previewUrl };
  } catch (err) {
    console.error(`[email] Failed to send (${type}):`, err.message);
    await db.prepare(
      `INSERT INTO email_logs (id, to_user_id, type, subject, preview_url, status) VALUES (?, ?, ?, ?, NULL, 'failed')`
    ).run(uuid(), toUserId, type, subject);
    return { ok: false, error: err.message };
  }
}

export function notifyOwnerHighMatchInterest({ owner, tenant, listing, score, explanation }) {
  return sendEmail({
    toUserId: owner.id,
    toAddress: owner.email,
    toName: owner.name,
    type: "high_match_interest",
    subject: `Strong match! ${tenant.name} is interested in "${listing.title}"`,
    html: `
      <p>Hi ${owner.name},</p>
      <p><strong>${tenant.name}</strong> just expressed interest in your listing
      <strong>${listing.title}</strong> (${listing.location}) with an AI compatibility
      score of <strong>${score}/100</strong>.</p>
      <p><em>${explanation}</em></p>
      <p>Log in to accept or decline this request.</p>
    `,
  });
}

export function notifyTenantInterestDecision({ tenant, owner, listing, status }) {
  const verb = status === "accepted" ? "accepted" : "declined";
  return sendEmail({
    toUserId: tenant.id,
    toAddress: tenant.email,
    toName: tenant.name,
    type: "interest_decision",
    subject: `Your interest in "${listing.title}" was ${verb}`,
    html: `
      <p>Hi ${tenant.name},</p>
      <p>${owner.name} has <strong>${verb}</strong> your interest request for
      <strong>${listing.title}</strong> (${listing.location}).</p>
      ${
        status === "accepted"
          ? "<p>You can now chat with the owner in real time on the platform.</p>"
          : "<p>Keep browsing for other listings that match your preferences.</p>"
      }
    `,
  });
}
