import "server-only";
import { randomInt } from "crypto";
import db from "@/db/db";
import { LOYALTY_PROJECT_ID, type LoyaltySettings } from "@/lib/loyalty";
import { sendToSubscribed } from "@/lib/loyaltySend";
import { SITE_CONFIG } from "@/lib/siteConfig";

// The two automatic follow-up texts (2026-12-13), run by the same daily job as
// birthdays (/api/loyalty/birthday-run), each behind its own admin switch:
//   - reminder: N days after joining (default 7), "your reward runs out soon",
//     skipped for members who already ordered since joining (matched by email).
//   - referral: N days after joining (default 21), a bring-a-friend text with
//     the member's own /rewards?ref=CODE link. Joins from it are credited.
// Each member gets each text once (reminderSentAt / referralSentAt). A 3-day
// catch-up window covers a missed daily run without texting old members.
// Both go through sendToSubscribed: SMS-subscribed only, quiet hours, STOP line.

const DAY = 86_400_000;
const CATCH_UP_DAYS = 3;
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const siteBase = () => SITE_CONFIG.siteUrl.replace(/\/$/, "");

export function newReferralCode(): string {
  let s = "";
  for (let i = 0; i < 7; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return s;
}

function joinedWindow(daysAfterJoin: number, now = Date.now()) {
  return { lte: new Date(now - daysAfterJoin * DAY), gt: new Date(now - (daysAfterJoin + CATCH_UP_DAYS) * DAY) };
}

type Result = { sent: number; due: number; queued?: boolean; skipped?: string; error?: string };

export async function runReminders(settings: LoyaltySettings): Promise<Result> {
  if (!settings.reminderEnabled || !settings.reminderMessage.trim()) return { sent: 0, due: 0, skipped: "off" };

  const contacts = await db.loyaltyContact.findMany({
    where: {
      projectId: LOYALTY_PROJECT_ID,
      smsSubscribed: true,
      phone: { not: null },
      reminderSentAt: null,
      createdAt: joinedWindow(settings.reminderDaysAfterJoin),
    },
    select: { id: true, phone: true, firstName: true, email: true, createdAt: true },
  });

  // Already came back? Then the reminder would be noise: skip (and never send later).
  const due: typeof contacts = [];
  const cameBack: string[] = [];
  for (const c of contacts) {
    const ordered = c.email
      ? await db.order.count({ where: { createdAt: { gt: c.createdAt }, user: { email: c.email } } })
      : 0;
    if (ordered > 0) cameBack.push(c.id);
    else due.push(c);
  }
  if (cameBack.length) {
    await db.loyaltyContact.updateMany({ where: { id: { in: cameBack } }, data: { reminderSentAt: new Date() } });
  }
  if (!due.length) return { sent: 0, due: 0 };

  const message = `${settings.reminderMessage.trim()} ${siteBase()}`;
  const res = await sendToSubscribed(message, "reminder_auto", due);
  // Mark only the members whose text actually went out; failures retry tomorrow.
  const okIds = due.filter((c) => c.phone && res.sentPhones?.includes(c.phone)).map((c) => c.id);
  if (okIds.length) await db.loyaltyContact.updateMany({ where: { id: { in: okIds } }, data: { reminderSentAt: new Date() } });
  const { sentPhones: _sent, ...rest } = res;
  return { ...rest, due: due.length };
}

export async function runReferrals(settings: LoyaltySettings): Promise<Result> {
  if (!settings.referralEnabled || !settings.referralMessage.trim()) return { sent: 0, due: 0, skipped: "off" };

  const contacts = await db.loyaltyContact.findMany({
    where: {
      projectId: LOYALTY_PROJECT_ID,
      smsSubscribed: true,
      phone: { not: null },
      referralSentAt: null,
      createdAt: joinedWindow(settings.referralDaysAfterJoin),
    },
    select: { id: true, phone: true, firstName: true, referralCode: true },
  });
  if (!contacts.length) return { sent: 0, due: 0 };

  // Members who joined before referral codes existed get one now.
  const rows = [];
  for (const c of contacts) {
    let code = c.referralCode;
    for (let tries = 0; !code && tries < 5; tries++) {
      try {
        code = (await db.loyaltyContact.update({ where: { id: c.id }, data: { referralCode: newReferralCode() } })).referralCode;
      } catch {
        /* code clash: try another */
      }
    }
    if (!code) continue;
    rows.push({ ...c, referralLink: `${siteBase()}/rewards?ref=${code}` });
  }
  if (!rows.length) return { sent: 0, due: 0 };

  // The message must carry the link; add it if the saved wording forgot it.
  const msg = settings.referralMessage.trim();
  const message = /\{referralLink\}/i.test(msg) ? msg : `${msg} {referralLink}`;
  const res = await sendToSubscribed(message, "referral_auto", rows);
  const okIds = rows.filter((c) => c.phone && res.sentPhones?.includes(c.phone)).map((c) => c.id);
  if (okIds.length) await db.loyaltyContact.updateMany({ where: { id: { in: okIds } }, data: { referralSentAt: new Date() } });
  const { sentPhones: _sent, ...rest } = res;
  return { ...rest, due: rows.length };
}
