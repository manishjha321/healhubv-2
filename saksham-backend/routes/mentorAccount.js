/**
 * backend/routes/mentorAccount.js
 *
 * POST /api/mentor/block        — admin blocks a mentor
 * POST /api/mentor/unblock      — admin unblocks a mentor
 * POST /api/mentor/delete       — admin hard-deletes a mentor account
 * POST /api/mentor/take-break   — mentor toggles break status
 * POST /api/mentor/end-break    — mentor ends break
 */

const express    = require("express");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

const router   = express.Router();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const transporter = nodemailer.createTransport({
  host:   process.env.BREVO_SMTP_HOST,
  port:   Number(process.env.BREVO_SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.BREVO_SMTP_USER,
    pass: process.env.BREVO_SMTP_PASS,
  },
});

const FROM = `HealHub <${process.env.BREVO_SMTP_USER}>`;

// ── POST /api/mentor/block ────────────────────────────────────
router.post("/block", async (req, res) => {
  try {
    const { mentorId, reason, adminEmail } = req.body;
    if (adminEmail !== process.env.ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const { data: mentor } = await supabase
      .from("mentors")
      .select("full_name, email")
      .eq("id", mentorId)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    await supabase.from("mentors").update({
      is_banned:   true,
      is_active:   false,
      ban_reason:  reason || "Violation of platform policies",
      banned_at:   new Date().toISOString(),
    }).eq("id", mentorId);

    // Email notification
    await transporter.sendMail({
      from:    FROM,
      to:      mentor.email,
      subject: "Your HealHub mentor account has been suspended",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px">
          <h2 style="color:#c62828">Account Suspended</h2>
          <p>Dear ${mentor.full_name},</p>
          <p>Your HealHub mentor account has been suspended.</p>
          <div style="background:#ffebee;padding:14px;border-radius:8px;margin:16px 0">
            <strong>Reason:</strong> ${reason || "Violation of platform policies"}
          </div>
          <p>To appeal or restore your account, you may pay the ₹1,000 reinstatement fee through your dashboard.</p>
          <p>— HealHub Admin Team</p>
        </div>
      `,
    });

    res.json({ success: true });
  } catch (err) {
    console.error("[mentorAccount] block error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/mentor/unblock ──────────────────────────────────
router.post("/unblock", async (req, res) => {
  try {
    const { mentorId, adminEmail } = req.body;
    if (adminEmail !== process.env.ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const { data: mentor } = await supabase
      .from("mentors")
      .select("full_name, email")
      .eq("id", mentorId)
      .single();

    await supabase.from("mentors").update({
      is_banned:  false,
      ban_reason: null,
      banned_at:  null,
      is_active:  true,
    }).eq("id", mentorId);

    await transporter.sendMail({
      from:    FROM,
      to:      mentor.email,
      subject: "✅ Your HealHub mentor account has been reinstated",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px">
          <h2 style="color:#2e7d32">Account Reinstated</h2>
          <p>Dear ${mentor.full_name}, your account has been reinstated. Welcome back!</p>
          <a href="${process.env.FRONTEND_URL}/mentordashboard"
             style="background:#3949ab;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;display:inline-block;margin-top:10px">
            Go to Dashboard →
          </a>
        </div>
      `,
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/mentor/delete ───────────────────────────────────
router.post("/delete", async (req, res) => {
  try {
    const { mentorId, confirmName, adminEmail } = req.body;
    if (adminEmail !== process.env.ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const { data: mentor } = await supabase
      .from("mentors")
      .select("full_name, email, id")
      .eq("id", mentorId)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    // Require name confirmation for safety
    //if (confirmName?.trim().toLowerCase() !== mentor.full_name?.trim().toLowerCase()) {
      //return res.status(400).json({ error: "Name confirmation does not match" });
    //}
    if (confirmName?.trim().toLowerCase() !== "delete") {
  return res.status(400).json({ error: "Type 'delete' to confirm permanent deletion" });
}

    // Delete storage files
    await supabase.storage.from("mentor-photos")
      .remove([`profiles/${mentorId}/photo.jpg`, `profiles/${mentorId}/photo.png`, `profiles/${mentorId}/photo.webp`]);

    // Delete availability
    await supabase.from("mentor_availability").delete().eq("mentor_id", mentorId);

    // Delete feedback
    await supabase.from("mentor_feedback").delete().eq("mentor_id", mentorId);

    // Delete notifications
    await supabase.from("mentor_notifications").delete().eq("recipient", mentor.email);

    // Delete wallet
    await supabase.from("mentor_wallets").delete().eq("mentor_id", mentorId);

    // Finally delete mentor record
    await supabase.from("mentors").delete().eq("id", mentorId);

    // Deletion email
    await transporter.sendMail({
      from:    FROM,
      to:      mentor.email,
      subject: "Your HealHub mentor account has been deleted",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px">
          <h2 style="color:#1a1a2e">Account Deleted</h2>
          <p>Dear ${mentor.full_name},</p>
          <p>Your HealHub mentor account and all associated data have been permanently deleted by our admin team.</p>
          <p>If you believe this was an error, please contact <a href="mailto:support@healhub.com">support@healhub.com</a>.</p>
        </div>
      `,
    });

    res.json({ success: true });
  } catch (err) {
    console.error("[mentorAccount] delete error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/mentor/take-break ───────────────────────────────
router.post("/take-break", async (req, res) => {
  try {
    const { mentorEmail } = req.body;

    const { data: mentor } = await supabase
      .from("mentors")
      .select("id, full_name, email")
      .eq("email", mentorEmail)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    // Check for active/upcoming confirmed sessions
    const now = new Date().toISOString().split("T")[0];
    const { data: sessions } = await supabase
      .from("appointments")
      .select("id, date, time, user_name, topic")
      .eq("mentor_email", mentorEmail)
      .eq("status", "confirmed")
      .gte("date", now);

    if (sessions && sessions.length > 0) {
      return res.status(400).json({
        error:    "You have upcoming sessions",
        sessions: sessions,
        message:  `Please cancel or complete your ${sessions.length} upcoming session(s) before taking a break.`,
      });
    }

    await supabase.from("mentors").update({
      is_on_break:      true,
      is_active:        false,
      break_started_at: new Date().toISOString(),
    }).eq("id", mentor.id);

    res.json({ success: true, message: "Break activated. Your profile is now hidden from users." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/mentor/end-break ────────────────────────────────
router.post("/end-break", async (req, res) => {
  try {
    const { mentorEmail } = req.body;

    await supabase.from("mentors").update({
      is_on_break:      false,
      is_active:        true,
      break_started_at: null,
    }).eq("email", mentorEmail);

    res.json({ success: true, message: "Welcome back! Your profile is now visible to users." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;