/**
 * cron/banCheck.js — Periodic ban check for all mentors
 *
 * Trigger: runs once daily at 2 AM
 * Checks all mentors: if 20+ reports AND rating < 2★ → trigger ban
 */

const cron    = require("node-cron");
const fetch   = require("node-fetch");
const { createClient } = require("@supabase/supabase-js");

const supabase    = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:5000";

// ── Daily ban audit — runs at 2 AM ────────────────────────────
cron.schedule("0 2 * * *", async () => {
  console.log("[banCheck] Running daily ban audit...");
  try {
    const { data: mentors } = await supabase
      .from("mentors")
      .select("id, email, full_name, report_count, rating, total_reviews, is_banned")
      .eq("is_active", true)
      .eq("is_banned", false);

    if (!mentors?.length) { console.log("[banCheck] No active mentors to check"); return; }

    let banned = 0;
    for (const mentor of mentors) {
      const shouldBan =
        (mentor.report_count >= 20) &&
        (mentor.total_reviews >= 10) &&
        (parseFloat(mentor.rating) < 2);

      if (shouldBan) {
        const banReason = `Auto-suspended: ${mentor.report_count} reports, ${mentor.rating}★ rating (threshold: 20 reports + <2.0★)`;
        await supabase.from("mentors").update({
          is_banned:  true,
          ban_reason: banReason,
          updated_at: new Date().toISOString(),
        }).eq("id", mentor.id);

        await supabase.from("ban_penalties").insert({
          mentor_id: mentor.id,
          amount:    1000,
          reason:    banReason,
          status:    "pending",
        });

        await supabase.from("mentor_notifications").insert({
          recipient: mentor.email,
          type:      "ban_notice",
          title:     "Account Suspended 🔴",
          message:   `${banReason}. Pay ₹1,000 penalty via your dashboard to restore access.`,
        });

        banned++;
        console.log(`[banCheck] Banned mentor: ${mentor.full_name} (${mentor.email})`);
      }
    }
    console.log(`[banCheck] Daily audit complete. Banned: ${banned}`);
  } catch (err) {
    console.error("[banCheck] Job error:", err.message);
  }
});

// ── Message cleanup — runs daily at 3 AM ─────────────────────
cron.schedule("0 3 * * *", async () => {
  try {
    const { error, count } = await supabase
      .from("chat_messages")
      .delete()
      .lt("expires_at", new Date().toISOString());

    if (!error) console.log(`[cleanup] Deleted expired chat messages`);
  } catch (err) {
    console.error("[cleanup] Error:", err.message);
  }
});

// ── Stale pending_payment cleanup — runs hourly ───────────────
// Remove appointments stuck in pending_payment for > 30 minutes
cron.schedule("0 * * * *", async () => {
  try {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const { error } = await supabase
      .from("appointments")
      .delete()
      .eq("status", "pending_payment")
      .lt("created_at", thirtyMinAgo);

    if (!error) console.log("[cleanup] Removed stale pending_payment appointments");
  } catch (err) {
    console.error("[cleanup] Stale payments error:", err.message);
  }
});

console.log("[banCheck] Cron jobs started");
module.exports = {};