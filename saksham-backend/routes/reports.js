/**
 * routes/reports.js — Report & Ban System
 *
 * POST /api/reports/file      — file a report against a mentor
 * POST /api/reports/respond   — mentor responds to a report (clarification)
 * GET  /api/reports/status    — user checks their report status
 * POST /api/reports/admin-review — admin reviews a report
 *
 * Auto-ban trigger: 20+ reports AND rating < 2★
 */

const express = require("express");
const { createClient } = require("@supabase/supabase-js");
const nodemailer = require("nodemailer");

const router  = express.Router();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const transporter = nodemailer.createTransport({
  host:   process.env.BREVO_SMTP_HOST,
  port:   Number(process.env.BREVO_SMTP_PORT),
  secure: false,
  auth: { user: process.env.BREVO_SMTP_USER, pass: process.env.BREVO_SMTP_PASS },
});

const fromAddress = `HealHub <${process.env.BREVO_SMTP_USER}>`;

// ── Check and apply auto-ban ──────────────────────────────────
async function checkAndApplyBan(mentorId) {
  const { data: mentor } = await supabase
    .from("mentors")
    .select("id, email, full_name, report_count, rating, total_reviews, is_banned")
    .eq("id", mentorId)
    .single();

  if (!mentor || mentor.is_banned) return;

  const shouldBan =
    mentor.report_count >= 20 &&
    mentor.total_reviews >= 10 &&
    parseFloat(mentor.rating) < 2;

  if (!shouldBan) {
    // Still warn if approaching threshold
    if (mentor.report_count >= 15 || (mentor.total_reviews >= 10 && parseFloat(mentor.rating) < 2.5)) {
      await supabase.from("mentor_notifications").insert({
        recipient: mentor.email,
        type:      "rating_warning",
        title:     "Account Warning ⚠️",
        message:   `Your account has ${mentor.report_count} reports and a rating of ${mentor.rating}. Reaching 20 reports with a rating below 2.0 will result in account suspension.`,
      });
    }
    return;
  }

  // Apply ban
  const banReason = `Account suspended: ${mentor.report_count} user reports and rating of ${mentor.rating}★ (below 2.0 threshold)`;

  await supabase.from("mentors").update({
    is_banned:    true,
    ban_reason:   banReason,
    updated_at:   new Date().toISOString(),
  }).eq("id", mentorId);

  // Create penalty record
  await supabase.from("ban_penalties").insert({
    mentor_id: mentorId,
    amount:    1000,
    reason:    banReason,
    status:    "pending",
  });

  // Cancel all upcoming appointments of banned mentor
  const { data: upcomingAppts } = await supabase
    .from("appointments")
    .select("id, user_email, user_name, total_paid")
    .eq("mentor_id", mentorId)
    .in("status", ["confirmed"])
    .gte("date", new Date().toISOString().split("T")[0]);

  if (upcomingAppts?.length) {
    for (const appt of upcomingAppts) {
      await supabase.from("appointments").update({
        status:       "cancelled_by_mentor",
        cancelled_at: new Date().toISOString(),
        refund_amount: appt.total_paid,
        refund_status: "pending",
      }).eq("id", appt.id);

      await supabase.from("mentor_notifications").insert({
        recipient: appt.user_email,
        type:      "appointment_cancelled",
        title:     "Appointment Cancelled — Full Refund",
        message:   `Your appointment has been cancelled due to mentor account suspension. You will receive a full refund of ₹${appt.total_paid} in 5–7 business days.`,
        data:      JSON.stringify({ refundAmount: appt.total_paid }),
      });
    }
  }

  // Notify admin
  const adminEmail = process.env.ADMIN_EMAIL;
  try {
    await transporter.sendMail({
      from:    fromAddress,
      to:      adminEmail,
      subject: `🔴 Mentor Auto-Banned: ${mentor.full_name}`,
      html: `
        <h2>Mentor Account Auto-Suspended</h2>
        <p><strong>Name:</strong> ${mentor.full_name}</p>
        <p><strong>Email:</strong> ${mentor.email}</p>
        <p><strong>Reports:</strong> ${mentor.report_count}</p>
        <p><strong>Rating:</strong> ${mentor.rating}★ (${mentor.total_reviews} reviews)</p>
        <p><strong>Reason:</strong> ${banReason}</p>
        <p>${upcomingAppts?.length || 0} upcoming appointments have been cancelled with full refunds.</p>
      `,
    });
  } catch (e) { console.error("Ban email failed:", e.message); }

  // Notify banned mentor
  await supabase.from("mentor_notifications").insert({
    recipient: mentor.email,
    type:      "ban_notice",
    title:     "Account Suspended 🔴",
    message:   `${banReason}. To restore your account, you must pay a ₹1000 penalty. Login to your dashboard to proceed.`,
  });

  // Send email to mentor
  try {
    await transporter.sendMail({
      from:    fromAddress,
      to:      mentor.email,
      subject: "Your HealHub Account Has Been Suspended",
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#c62828;">Account Suspended</h2>
          <p>Dear ${mentor.full_name},</p>
          <p>Your HealHub mentor account has been suspended due to:</p>
          <ul>
            <li>${mentor.report_count} user reports against your sessions</li>
            <li>Average rating of ${mentor.rating}★ (minimum required: 2.0★)</li>
          </ul>
          <p><strong>To restore your account:</strong></p>
          <ol>
            <li>Log in to your mentor dashboard</li>
            <li>Pay the ₹1,000 platform penalty</li>
            <li>Your account will be restored immediately after payment</li>
          </ol>
          <p>If you believe this is a mistake, please contact our support team.</p>
          <p>— HealHub Team</p>
        </div>
      `,
    });
  } catch (e) { console.error("Ban mentor email failed:", e.message); }
}

// ── POST /api/reports/file ────────────────────────────────────
router.post("/file", async (req, res) => {
  try {
    const { appointmentId, mentorId, reportedBy, category, description } = req.body;

    if (!appointmentId || !mentorId || !reportedBy || !category) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Verify the user actually had this appointment
    const { data: appt } = await supabase
      .from("appointments")
      .select("id, status, mentor_id, user_email")
      .eq("id", appointmentId)
      .eq("mentor_id", mentorId)
      .single();

    if (!appt) return res.status(404).json({ error: "Appointment not found" });
    if (appt.user_email !== reportedBy) return res.status(403).json({ error: "Unauthorized" });

    // Check one report per session
    const { data: existingReport } = await supabase
      .from("mentor_reports")
      .select("id")
      .eq("appointment_id", appointmentId)
      .eq("reported_by", reportedBy)
      .maybeSingle();

    if (existingReport) {
      return res.status(409).json({ error: "You have already reported this session" });
    }

    // Insert report
    const { error } = await supabase.from("mentor_reports").insert({
      appointment_id: appointmentId,
      mentor_id:      mentorId,
      reported_by:    reportedBy,
      category,
      description:    description || "",
      status:         "pending",
    });

    if (error) throw error;

    // Fetch updated mentor data
    const { data: mentor } = await supabase
      .from("mentors")
      .select("id, email, full_name, report_count, rating, total_reviews")
      .eq("id", mentorId)
      .single();

    // Send clarification request to mentor
    await supabase.from("mentor_notifications").insert({
      recipient: mentor.email,
      type:      "report_clarification",
      title:     "Report Filed Against Your Session",
      message:   `A user has filed a report (${category.replace(/_/g, " ")}) against one of your sessions. Please review and respond if needed. Our team will investigate within 48 hours.`,
      data:      JSON.stringify({ appointmentId, category }),
    });

    // Check if auto-ban should be triggered
    await checkAndApplyBan(mentorId);

    // Notify admin
    try {
      await transporter.sendMail({
        from:    fromAddress,
        to:      process.env.ADMIN_EMAIL,
        subject: `New Mentor Report: ${category}`,
        html: `<p><strong>Mentor:</strong> ${mentor.full_name} (${mentor.email})</p><p><strong>Category:</strong> ${category}</p><p><strong>Description:</strong> ${description || "N/A"}</p><p><strong>Total reports:</strong> ${mentor.report_count}</p><p><strong>Rating:</strong> ${mentor.rating}★</p>`,
      });
    } catch (e) {}

    res.json({ success: true, message: "Report submitted. Our team will review within 48 hours." });
  } catch (err) {
    console.error("file report error:", err);
    res.status(500).json({ error: err.message || "Failed to file report" });
  }
});

// ── GET /api/reports/status ───────────────────────────────────
router.get("/status", async (req, res) => {
  try {
    const { userEmail } = req.query;
    if (!userEmail) return res.status(400).json({ error: "Email required" });

    const { data } = await supabase
      .from("mentor_reports")
      .select("id, category, status, created_at, admin_note")
      .eq("reported_by", userEmail)
      .order("created_at", { ascending: false })
      .limit(10);

    res.json({ reports: data || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/reports/admin-review ───────────────────────────
router.post("/admin-review", async (req, res) => {
  try {
    const { reportId, status, adminNote, adminEmail } = req.body;

    // Verify admin
    if (adminEmail !== process.env.ADMIN_EMAIL) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    await supabase.from("mentor_reports").update({
      status,
      admin_note: adminNote || "",
    }).eq("id", reportId);

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;