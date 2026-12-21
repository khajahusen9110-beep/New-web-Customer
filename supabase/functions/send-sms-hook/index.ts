import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Supabase Auth "Send SMS" hook. Login OTPs go out on WHATSAPP first (approved Authentication template
// `sndmart_otp`); SMS (MSG91, paid) is only the backup:
//   - WhatsApp rejects the request right away             -> SMS at once
//   - WhatsApp accepted but later reports "failed"          -> SMS
//   - WhatsApp not "delivered" within ~16 seconds           -> SMS (the code is the same, so either one works)
// Kill switch: set the secret OTP_CHANNEL=sms_only to go back to SMS only without a deploy.
// Only Supabase Auth can call this (signed webhook). Every send goes through api_guard_check('sms_otp'):
// per-number cooldown and hourly/daily quota, global caps and the kill switch (api_guard_config.enabled).
// Never log the OTP, the phone number or a provider's response body.
//
// Supabase Auth waits at most 5 seconds for this hook, so it answers as soon as WhatsApp has accepted the
// message; the delivery check and the SMS backup run in the background (EdgeRuntime.waitUntil).

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
// Supabase Auth shows `message` to the user, so keep it free of provider details.
// The error goes in the body of an HTTP 200 answer: Supabase Auth then returns `http_code` and `message` to the
// app. Answering with the error code itself (429, 500) made Auth reply "500: Service currently unavailable due
// to hook" instead, and a 429 is even retried by Auth.
const hookError = (message: string, status: number) => json({ error: { http_code: status, message } }, 200);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Indian mobile numbers only (the apps only offer +91). Blocks international SMS pumping.
const INDIAN_MOBILE = /^91[6-9]\d{9}$/;

const WA_TEMPLATE = "sndmart_otp";
// Languages the template exists in, in order of preference. Add "en" here once the English version is approved.
const WA_LANGS = ["kn", "en", "en_US"];

async function alertAdmins(text: string) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN_1");
  const chatId = Deno.env.get("TELEGRAM_CHAT_ID_1");
  if (!token || !chatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    console.error("send-sms-hook: admin alert failed");
  }
}

// WhatsApp: resolves with Meta's message id when Meta accepted it, or null.
async function sendWhatsApp(phone: string, otp: string): Promise<string | null> {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneNumberId) return null;
  for (const lang of WA_LANGS) {
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: phone,
          type: "template",
          template: {
            name: WA_TEMPLATE,
            language: { code: lang },
            components: [
              { type: "body", parameters: [{ type: "text", text: otp }] },
              { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
            ],
          },
        }),
        signal: AbortSignal.timeout(3000),
      });
      const raw = await res.text().catch(() => "");
      if (res.ok) {
        try { return JSON.parse(raw)?.messages?.[0]?.id ?? "accepted"; } catch { return "accepted"; }
      }
      // 132001 = template not found in this language: try the next language. Anything else: give up.
      let code = 0;
      try { code = JSON.parse(raw)?.error?.code ?? 0; } catch { /* keep 0 */ }
      console.error("send-sms-hook: WhatsApp returned HTTP", res.status, "code", code);
      if (code !== 132001) return null;
    } catch {
      console.error("send-sms-hook: WhatsApp request failed");
      return null;
    }
  }
  return null;
}

// SMS backup (MSG91). Resolves true when MSG91 accepted it.
async function sendSms(phone: string, otp: string): Promise<boolean> {
  const authKey = Deno.env.get("MSG91_AUTH_KEY");
  const templateId = Deno.env.get("MSG91_TEMPLATE_ID");
  if (!authKey || !templateId) {
    console.error("send-sms-hook: MSG91 secrets are not configured");
    return false;
  }
  try {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: { authkey: authKey, "Content-Type": "application/json" },
      body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [{ mobiles: phone, OTP: otp }] }),
      signal: AbortSignal.timeout(20000),
    });
    await res.text().catch(() => ""); // drain without logging (it can echo the number)
    if (!res.ok) {
      console.error("send-sms-hook: MSG91 returned HTTP", res.status);
      return false;
    }
    return true;
  } catch {
    console.error("send-sms-hook: MSG91 request failed");
    return false;
  }
}

// Runs after the hook has answered: watches the WhatsApp delivery status and sends the SMS backup if needed.
async function followUp(admin: ReturnType<typeof createClient>, messageId: string, phone: string, otp: string) {
  try {
    for (let i = 0; i < 8; i++) {
      await sleep(2000);
      const { data } = await admin.from("whatsapp_events").select("status").eq("wa_message_id", messageId).eq("direction", "status");
      const seen = new Set(((data ?? []) as { status: string | null }[]).map((r) => r.status));
      if (seen.has("delivered") || seen.has("read")) return; // WhatsApp worked: no SMS
      if (seen.has("failed")) break; // WhatsApp could not deliver: SMS now
    }
    console.warn("send-sms-hook: WhatsApp OTP not delivered in time, sending the SMS backup");
    await sendSms(phone, otp);
  } catch {
    console.error("send-sms-hook: follow-up failed");
    await sendSms(phone, otp);
  }
}

Deno.serve(async (req) => {
  let data: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    let hookSecret = Deno.env.get("SEND_SMS_HOOK_SECRET");
    if (!hookSecret) {
      console.error("send-sms-hook: SEND_SMS_HOOK_SECRET is not configured");
      return hookError("SMS service is not available right now. Please try again later.", 500);
    }
    if (hookSecret.startsWith("v1,")) hookSecret = hookSecret.slice(3);
    const payload = await req.text();
    data = new Webhook(hookSecret).verify(payload, Object.fromEntries(req.headers)) as typeof data;
  } catch {
    console.error("send-sms-hook: rejected request with an invalid webhook signature");
    // Not from Supabase Auth: a real 401, so nobody else gets a well-formed answer.
    return json({ error: { http_code: 401, message: "Unauthorized" } }, 401);
  }

  const phone = String(data?.user?.phone ?? "").replace(/\D/g, "");
  const otp = String(data?.sms?.otp ?? "");
  if (!INDIAN_MOBILE.test(phone)) {
    return hookError("Please enter a valid Indian mobile number.", 400);
  }
  if (!/^\d{4,10}$/.test(otp)) {
    console.error("send-sms-hook: unexpected OTP format");
    return hookError("Could not send OTP right now. Please try again.", 500);
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Rate limits / quotas / kill switch. If the check itself fails, log it and still send, so a
  // database hiccup cannot lock every user out of login.
  try {
    const { data: guard, error } = await admin.rpc("api_guard_check", { p_endpoint: "sms_otp", p_subject: phone });
    if (error) {
      console.error("send-sms-hook: guard check failed:", error.code ?? "unknown");
    } else {
      if (guard?.alert) {
        await alertAdmins(
          `⚠️ Sndmart OTP alert: ${guard.alert}. Sent this hour: ${guard.hourly_count}, today: ${guard.daily_count}. ` +
            `Check api_usage_hourly; set api_guard_config.enabled = false for 'sms_otp' to stop OTP sending.`,
        );
      }
      if (!guard?.allowed) {
        return hookError(guard?.message ?? "Too many OTP requests. Please try again later.", 429);
      }
    }
  } catch {
    console.error("send-sms-hook: guard check threw");
  }

  // ---- WhatsApp first ----
  const smsOnly = (Deno.env.get("OTP_CHANNEL") ?? "").trim().toLowerCase() === "sms_only";
  if (!smsOnly) {
    const waId = await sendWhatsApp(phone, otp);
    if (waId) {
      // @ts-ignore EdgeRuntime is provided by the Supabase edge runtime
      const keepAlive = typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil;
      if (keepAlive && waId !== "accepted") {
        // @ts-ignore
        EdgeRuntime.waitUntil(followUp(admin, waId, phone, otp));
      }
      return json({});
    }
    console.warn("send-sms-hook: WhatsApp did not accept the OTP, using SMS");
  }

  // ---- SMS backup (WhatsApp rejected, not configured, or switched off) ----
  const sms = sendSms(phone, otp);
  const early = await Promise.race([sms, sleep(3500).then(() => "slow" as const)]);
  if (early === false) return hookError("Could not send OTP right now. Please try again.", 500);
  if (early === "slow") {
    console.warn("send-sms-hook: MSG91 slow (>3.5 s), finishing the send in the background");
    // @ts-ignore
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(sms);
  }
  return json({});
});
