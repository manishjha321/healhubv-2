/**
 * backend/routes/mentorApplication.js
 *
 * Fixes:
 *  ✅ Interview email now actually sends via SMTP (was missing before)
 *  ✅ Approve/Reject emails send custom admin note to applicant
 *  ✅ Archive endpoint added
 *  ✅ Status check endpoint preserved
 *
 * POST /api/mentor-application/notify-admin
 * POST /api/mentor-application/update-status   ← NEW (called from AdminPanel)
 * GET  /api/mentor-application/status
 */

const express    = require("express");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

const router   = express.Router();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ── SMTP transporter ──────────────────────────────────────────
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

// ── Email templates ───────────────────────────────────────────
const emailTemplates = {
  approved: (name, note) => ({
    subject: "🎉 You're approved as a HealHub Mentor!",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:32px 16px">
        <div style="background:#fff;border-radius:16px;padding:32px;box-shadow:0 4px 24px rgba(92,107,192,.1)">
          <h1 style="color:#3949ab;font-size:1.6rem;margin-bottom:8px">Congratulations, ${name}! 🎉</h1>
          <p style="color:#444;line-height:1.7">Your HealHub mentor application has been <strong style="color:#2e7d32">approved</strong>.</p>
          ${note ? `<div style="background:#e8f5e9;border-radius:10px;padding:14px;margin:16px 0;color:#2e7d32"><strong>Note from our team:</strong><br/>${note}</div>` : ""}
          <h3 style="color:#1a1a2e;margin-top:24px">Next steps:</h3>
          <ol style="color:#444;line-height:2">
            <li>Log in to HealHub</li>
            <li>Click <strong>"Continue as Mentor"</strong></li>
            <li>Complete your public mentor profile</li>
            <li>Set your availability and go live!</li>
          </ol>
          <a href="${process.env.FRONTEND_URL}" style="display:inline-block;margin-top:20px;padding:12px 28px;background:#3949ab;color:#fff;border-radius:10px;text-decoration:none;font-weight:700">
            Complete Your Profile →
          </a>
          <p style="color:#888;font-size:.8rem;margin-top:24px">— HealHub Team 💙</p>
        </div>
      </div>
    `,
  }),

  rejected: (name, note) => ({
    subject: "Update on your HealHub Mentor Application",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:32px 16px">
        <div style="background:#fff;border-radius:16px;padding:32px;box-shadow:0 4px 24px rgba(92,107,192,.1)">
          <h1 style="color:#1a1a2e;font-size:1.6rem;margin-bottom:8px">Application Update</h1>
          <p style="color:#444;line-height:1.7">Dear ${name},</p>
          <p style="color:#444;line-height:1.7">After careful review, we are unable to approve your mentor application at this time.</p>
          ${note ? `<div style="background:#ffebee;border-radius:10px;padding:14px;margin:16px 0;color:#c62828"><strong>Reason:</strong><br/>${note}</div>` : ""}
          <p style="color:#444;line-height:1.7">You are welcome to reapply after <strong>6 months</strong> with updated credentials.</p>
          <p style="color:#888;font-size:.8rem;margin-top:24px">— HealHub Team 💙</p>
        </div>
      </div>
    `,
  }),

  // ✅ FIX: Interview email now sends actual custom message
  interview: (name, note) => ({
    subject: "📞 You've been shortlisted — HealHub Mentor Interview",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:32px 16px">
        <div style="background:#fff;border-radius:16px;padding:32px;box-shadow:0 4px 24px rgba(92,107,192,.1)">
          <h1 style="color:#3949ab;font-size:1.6rem;margin-bottom:8px">You've been shortlisted! 🌟</h1>
          <p style="color:#444;line-height:1.7">Dear ${name},</p>
          <p style="color:#444;line-height:1.7">We've reviewed your HealHub mentor application and would like to invite you for a short interview.</p>
          ${note
            ? `<div style="background:#e8eaf6;border-radius:10px;padding:16px;margin:20px 0;color:#3949ab;line-height:1.7">
                <strong>Message from our team:</strong><br/><br/>${note}
               </div>`
            : `<p style="color:#444;line-height:1.7">Our team will reach out within 2 business days to schedule a 20-minute video call at your convenience.</p>`
          }
          <h3 style="color:#1a1a2e;margin-top:20px">What to expect:</h3>
          <ul style="color:#444;line-height:2">
            <li>20-minute video call with our mentor review team</li>
            <li>Discussion about your experience and approach</li>
            <li>Overview of HealHub's platform and community guidelines</li>
          </ul>
          <p style="color:#444;line-height:1.7;margin-top:16px">Please reply to this email with your preferred time slots.</p>
          <p style="color:#888;font-size:.8rem;margin-top:24px">— HealHub Mentor Review Team 💙</p>
        </div>
      </div>
    `,
  }),
};

// ── POST /api/mentor-application/notify-admin ─────────────────
router.post("/notify-admin", async (req, res) => {
  try {
    const { applicantName, applicantEmail, applicationId } = req.body;
    if (!applicantName || !applicantEmail) {
      return res.status(400).json({ error: "Missing fields" });
    }

    // Notify admin
    await transporter.sendMail({
      from:    FROM,
      to:      process.env.ADMIN_EMAIL,
      subject: `New Mentor Application: ${applicantName}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px">
          <h2 style="color:#3949ab">New Mentor Application</h2>
          <p><strong>Name:</strong> ${applicantName}</p>
          <p><strong>Email:</strong> ${applicantEmail}</p>
          <p><strong>Application ID:</strong> ${applicationId}</p>
          <a href="${process.env.FRONTEND_URL}/admin"
             style="background:#3949ab;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;display:inline-block;margin-top:10px">
            Review Application →
          </a>
        </div>
      `,
    });

    // Confirm to applicant
    await transporter.sendMail({
      from:    FROM,
      to:      applicantEmail,
      subject: "HealHub Mentor Application Received ✅",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:32px 16px">
          <div style="background:#fff;border-radius:16px;padding:32px">
            <h2 style="color:#3949ab">Application Received!</h2>
            <p>Dear ${applicantName},</p>
            <p>Thank you for applying to become a HealHub mentor. We'll review your application within 3–5 business days.</p>
            <ol style="line-height:2;color:#444">
              <li><strong>Document Review (3–5 days)</strong></li>
              <li><strong>Interview</strong> — if shortlisted</li>
              <li><strong>Onboarding</strong> — after approval</li>
            </ol>
            <p>— HealHub Team 💙</p>
          </div>
        </div>
      `,
    });

    res.json({ success: true });
  } catch (err) {
    console.error("notify-admin error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/mentor-application/update-status ────────────────
// Called from AdminPanel when admin approves / rejects / schedules interview
router.post("/update-status", async (req, res) => {
  try {
    const { applicationId, status, note, adminEmail } = req.body;

    // Verify caller is admin
    if (adminEmail !== process.env.ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    // Fetch application
    const { data: app, error: fetchErr } = await supabase
      .from("mentor_applications")
      .select("full_name, email, status")
      .eq("id", applicationId)
      .single();

    if (fetchErr || !app) {
      return res.status(404).json({ error: "Application not found" });
    }

    // Update status + archive if approved/rejected
    const updates = {
      status,
      admin_note:  note || "",
      updated_at:  new Date().toISOString(),
      is_archived: status === "approved" || status === "rejected",
    };

    const { error: updateErr } = await supabase
      .from("mentor_applications")
      .update(updates)
      .eq("id", applicationId);

    if (updateErr) throw updateErr;

    // If approved → create mentor record
    if (status === "approved") {
      const { data: existing } = await supabase
        .from("mentors")
        .select("id")
        .eq("email", app.email)
        .maybeSingle();

      if (!existing) {
        await supabase.from("mentors").insert({
          full_name:  app.full_name,
          email:      app.email,
          is_active:  false, // inactive until profile is completed
          is_banned:  false,
          created_at: new Date().toISOString(),
        });
      }
    }

    // Send email with the custom note
    const template = emailTemplates[status];
    if (template) {
      const { subject, html } = template(app.full_name, note);
      await transporter.sendMail({ from: FROM, to: app.email, subject, html });
    }

    // In-app notification
    await supabase.from("mentor_notifications").insert({
      recipient:  app.email,
      type:       "application_update",
      title:      `Application ${status.charAt(0).toUpperCase() + status.slice(1)}`,
      message:    note || emailTemplates[status]?.(app.full_name, "")?.subject || "",
      is_read:    false,
      created_at: new Date().toISOString(),
    });

    res.json({ success: true });
  } catch (err) {
    console.error("update-status error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/mentor-application/status ───────────────────────
router.get("/status", async (req, res) => {
  try {
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: "Email required" });

    const { data } = await supabase
      .from("mentor_applications")
      .select("id, status, created_at, admin_note")
      .eq("email", email.toLowerCase())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    res.json(data
      ? { status: data.status, createdAt: data.created_at, note: data.admin_note }
      : { status: null }
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;