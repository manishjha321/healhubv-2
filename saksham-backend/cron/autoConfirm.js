/**
 * cron/autoConfirm.js — Auto-confirm sessions after 1 hour grace period
 *
 * Trigger: every 5 minutes via node-cron
 * Logic: If session is completed (end time passed) and user hasn't confirmed
 *        within 1 hour → auto-confirm and trigger payout
 *
 * Install: npm install node-cron
 * Usage in index.js: require('./cron/autoConfirm')
 */

const cron    = require("node-cron");
const fetch   = require("node-fetch");
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:5000";

// ── Auto-confirm job — runs every 5 minutes ───────────────────
cron.schedule("*/5 * * * *", async () => {
  try {
    const now = new Date().toISOString();

    // Find sessions ready for auto-confirm:
    //   status=confirmed, session_confirmed_by_user=false, auto_confirm_at <= now
    const { data: sessions, error } = await supabase
      .from("appointments")
      .select("id, user_email, mentor_email, mentor_name, user_name, session_price, mentor_id")
      .eq("status", "confirmed")
      .eq("session_confirmed_by_user", false)
      .lte("auto_confirm_at", now);

    if (error) { console.error("[autoConfirm] Query error:", error.message); return; }
    if (!sessions?.length) return;

    console.log(`[autoConfirm] Auto-confirming ${sessions.length} session(s)`);

    for (const session of sessions) {
      try {
        // Call the confirm-session endpoint
        const res = await fetch(`${BACKEND_URL}/api/payment/confirm-session`, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId: session.id,
            userEmail:     session.user_email,
            autoConfirmed: true,
          }),
        });

        if (!res.ok) {
          const errData = await res.json();
          console.error(`[autoConfirm] Failed for ${session.id}:`, errData.error);
          continue;
        }

        // Notify user that session was auto-confirmed
        await supabase.from("mentor_notifications").insert({
          recipient: session.user_email,
          type:      "session_confirmed",
          title:     "Session Auto-Confirmed ✅",
          message:   `Your session with ${session.mentor_name} has been automatically confirmed and the mentor has been paid. If you have any issues, please contact support within 24 hours.`,
          data:      JSON.stringify({ appointmentId: session.id }),
        });

        console.log(`[autoConfirm] ✅ Auto-confirmed session ${session.id}`);
      } catch (err) {
        console.error(`[autoConfirm] Error for session ${session.id}:`, err.message);
      }
    }
  } catch (err) {
    console.error("[autoConfirm] Job error:", err.message);
  }
});

console.log("[autoConfirm] Cron job started (every 5 minutes)");

module.exports = {};