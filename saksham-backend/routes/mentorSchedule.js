/**
 * routes/mentorSchedule.js
 *
 * POST /api/mentor-schedule/cancel-session   — mentor cancels, ₹50 fine if < 6hrs
 * POST /api/mentor-schedule/day-off/add      — schedule a day off
 * DELETE /api/mentor-schedule/day-off/remove — remove a day off
 * GET  /api/mentor-schedule/day-off/list     — get all scheduled day offs
 *
 * Fine logic:
 *   - Mentor cancels < 6 hours before session → ₹50 deducted from next payout
 *   - Fine stored as negative wallet_transaction
 *   - User gets full refund regardless
 *   - Mentor gets notification about fine
 *
 * Day off logic:
 *   - Mentor picks specific dates → no bookings allowed on those days
 *   - MentorsPage checks day offs before showing available slots
 *   - Mentor can add/remove from dashboard calendar
 */

const express    = require("express");
const nodemailer = require("nodemailer");
const Razorpay   = require("razorpay");
const crypto     = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const router   = express.Router();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

const transporter = nodemailer.createTransport({
  host:   process.env.BREVO_SMTP_HOST,
  port:   Number(process.env.BREVO_SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.BREVO_SMTP_USER,
    pass: process.env.BREVO_SMTP_PASS,
  },
});

const FROM         = `HealHub <${process.env.BREVO_SMTP_USER}>`;
const MENTOR_FINE  = 50; // ₹50 fine for cancelling < 6 hours before session

// ── POST /api/mentor-schedule/cancel-session ─────────────────
router.post("/cancel-session", async (req, res) => {
  try {
    const { appointmentId, mentorEmail, reason } = req.body;

    if (!appointmentId || !mentorEmail) {
      return res.status(400).json({ error: "Missing fields" });
    }

    // Fetch appointment
    const { data: appt, error: apptErr } = await supabase
      .from("appointments")
      .select("*, mentor:mentor_id(id, email, full_name)")
      .eq("id", appointmentId)
      .eq("mentor_email", mentorEmail)
      .single();

    if (apptErr || !appt) {
      return res.status(404).json({ error: "Appointment not found" });
    }

    if (["cancelled_by_user", "cancelled_by_mentor", "refunded"].includes(appt.status)) {
      return res.status(400).json({ error: "Appointment is already cancelled" });
    }

    if (["completed", "completed_with_feedback"].includes(appt.status)) {
      return res.status(400).json({ error: "Cannot cancel a completed session" });
    }

    // Calculate hours until session
    const sessionDateTime = new Date(`${appt.date}T${appt.time}`);
    const hoursUntil      = (sessionDateTime - new Date()) / (1000 * 60 * 60);

    if (hoursUntil <= 0) {
      return res.status(400).json({ error: "Session has already started or passed" });
    }

    // ── Fine logic ────────────────────────────────────────────
    const isLateCancel = hoursUntil < 6;
    const fine         = isLateCancel ? MENTOR_FINE : 0;

    // Fetch payment for refund
    const { data: payment } = await supabase
      .from("payments")
      .select("*")
      .eq("appointment_id", appointmentId)
      .single();

    // Full refund to user (mentor bears the cost)
    let refundId = null;
    if (payment?.razorpay_payment_id) {
      try {
        const refund = await razorpay.payments.refund(payment.razorpay_payment_id, {
          amount: (appt.session_price + 10) * 100, // full refund in paise
          notes:  { appointmentId, reason: "mentor_cancellation" },
        });
        refundId = refund.id;
      } catch (refundErr) {
        console.error("[mentorSchedule] Refund failed:", refundErr.message);
        // Don't block cancellation — handle refund manually
      }
    }

    // Update appointment status
    await supabase.from("appointments").update({
      status:           "cancelled_by_mentor",
      cancelled_at:     new Date().toISOString(),
      cancellation_reason: reason || "Mentor cancelled",
      cancelled_by:     "mentor",
      refund_amount:    appt.session_price + 10,
      refund_status:    refundId ? "pending" : "manual",
    }).eq("id", appointmentId);

    // Update payment record
    if (payment) {
      await supabase.from("payments").update({
        status:        "refunded",
        refund_id:     refundId,
        refund_amount: appt.session_price + 10,
        refund_status: refundId ? "pending" : "manual",
      }).eq("appointment_id", appointmentId);
    }

    // ── Apply fine if < 6 hours ───────────────────────────────
    if (isLateCancel) {
      // Get mentor wallet
      const { data: mentor } = await supabase
        .from("mentors")
        .select("id")
        .eq("email", mentorEmail)
        .single();

      if (mentor) {
        // Log fine as negative transaction
        await supabase.from("wallet_transactions").insert({
          mentor_id:      mentor.id,
          appointment_id: appointmentId,
          type:           "late_cancel_fine",
          amount:         MENTOR_FINE,
          description:    `₹${MENTOR_FINE} fine — cancelled session less than 6 hours before (${appt.date} at ${String(appt.time).slice(0,5)})`,
          recipient:      "platform",
        });

        // Deduct from wallet balance
        const { data: wallet } = await supabase
          .from("mentor_wallets")
          .select("balance, pending_payout")
          .eq("mentor_id", mentor.id)
          .single();

        if (wallet) {
          await supabase.from("mentor_wallets").update({
            balance:        Math.max(0, (wallet.balance || 0) - MENTOR_FINE),
            pending_payout: Math.max(0, (wallet.pending_payout || 0) - MENTOR_FINE),
          }).eq("mentor_id", mentor.id);
        }
      }

      // Notify mentor about fine
      await supabase.from("mentor_notifications").insert({
        recipient:  mentorEmail,
        type:       "late_cancel_fine",
        title:      `⚠️ ₹${MENTOR_FINE} fine applied`,
        message:    `You cancelled a session less than 6 hours before it was scheduled (${appt.date} at ${String(appt.time).slice(0,5)}). A ₹${MENTOR_FINE} fine has been deducted from your next payout.`,
        is_read:    false,
        created_at: new Date().toISOString(),
      });

      // Email mentor about fine
      try {
        await transporter.sendMail({
          from:    FROM,
          to:      mentorEmail,
          subject: `⚠️ Late cancellation fine — ₹${MENTOR_FINE} deducted`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:24px">
              <div style="background:#fff;border-radius:16px;padding:28px">
                <h2 style="color:#e65100">⚠️ Late Cancellation Fine</h2>
                <p>Dear ${appt.mentor?.full_name || "Mentor"},</p>
                <p>You cancelled a session <strong>less than 6 hours</strong> before the scheduled time:</p>
                <div style="background:#fff3e0;padding:14px;border-radius:10px;margin:16px 0">
                  <p style="margin:4px 0"><strong>Session:</strong> ${appt.date} at ${String(appt.time).slice(0,5)}</p>
                  <p style="margin:4px 0"><strong>User:</strong> ${appt.user_name || appt.user_email}</p>
                  <p style="margin:4px 0"><strong>Fine:</strong> ₹${MENTOR_FINE}</p>
                </div>
                <p>This ₹${MENTOR_FINE} has been deducted from your next payout.</p>
                <h3 style="color:#1a1a2e">How to avoid fines:</h3>
                <ul style="color:#555;line-height:2">
                  <li>Use <strong>Schedule Day Off</strong> in your dashboard to block dates in advance</li>
                  <li>Cancel sessions at least <strong>6 hours before</strong> the scheduled time</li>
                  <li>Use the <strong>Take a Break</strong> feature if you need extended time off</li>
                </ul>
                <p style="color:#888;font-size:.8rem;margin-top:20px">— HealHub Platform</p>
              </div>
            </div>
          `,
        });
      } catch (emailErr) {
        console.warn("[mentorSchedule] Fine email failed:", emailErr.message);
      }
    }

    // ── Email user about cancellation + refund ────────────────
    try {
      await transporter.sendMail({
        from:    FROM,
        to:      appt.user_email,
        subject: "Your HealHub session has been cancelled — Full refund initiated",
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f8f9ff;padding:24px">
            <div style="background:#fff;border-radius:16px;padding:28px">
              <h2 style="color:#3949ab">Session Cancelled</h2>
              <p>Dear ${appt.user_name || "there"},</p>
              <p>Unfortunately, your mentor has cancelled the following session:</p>
              <div style="background:#e8eaf6;padding:14px;border-radius:10px;margin:16px 0">
                <p style="margin:4px 0"><strong>Date:</strong> ${appt.date}</p>
                <p style="margin:4px 0"><strong>Time:</strong> ${String(appt.time).slice(0,5)}</p>
                <p style="margin:4px 0"><strong>Mentor:</strong> ${appt.mentor?.full_name || appt.mentor_name}</p>
                ${reason ? `<p style="margin:4px 0"><strong>Reason:</strong> ${reason}</p>` : ""}
              </div>
              <div style="background:#e8f5e9;padding:14px;border-radius:10px;margin:16px 0">
                <strong style="color:#2e7d32">✅ Full refund of ₹${appt.session_price + 10} has been initiated</strong>
                <p style="color:#555;font-size:.875rem;margin:6px 0 0">It will appear in your account within 5–7 business days.</p>
              </div>
              <p>We sincerely apologise for the inconvenience. You can book a session with another mentor on HealHub.</p>
              <a href="${process.env.FRONTEND_URL}/mentors"
                 style="display:inline-block;margin-top:12px;padding:12px 24px;background:#3949ab;color:#fff;border-radius:8px;text-decoration:none;font-weight:700">
                Find Another Mentor →
              </a>
              <p style="color:#888;font-size:.8rem;margin-top:20px">— HealHub Team 💙</p>
            </div>
          </div>
        `,
      });
    } catch (emailErr) {
      console.warn("[mentorSchedule] User email failed:", emailErr.message);
    }

    // Close chat session
    await supabase.from("chat_sessions")
      .update({ status: "closed", ended_at: new Date().toISOString() })
      .eq("appointment_id", appointmentId);

    res.json({
      success:      true,
      fineApplied:  isLateCancel,
      fineAmount:   fine,
      refundAmount: appt.session_price + 10,
      message:      isLateCancel
        ? `Session cancelled. ₹${MENTOR_FINE} fine applied for late cancellation (< 6 hours). Full refund of ₹${appt.session_price + 10} sent to user.`
        : `Session cancelled. Full refund of ₹${appt.session_price + 10} sent to user.`,
    });
  } catch (err) {
    console.error("[mentorSchedule] cancel-session error:", err.message);
    res.status(500).json({ error: err.message || "Cancellation failed" });
  }
});

// ── POST /api/mentor-schedule/day-off/add ────────────────────
router.post("/day-off/add", async (req, res) => {
  try {
    const { mentorEmail, date, reason } = req.body;

    if (!mentorEmail || !date) {
      return res.status(400).json({ error: "mentorEmail and date required" });
    }

    // Validate date is in the future
    if (new Date(date) < new Date().setHours(0, 0, 0, 0)) {
      return res.status(400).json({ error: "Cannot schedule a day off in the past" });
    }

    // Check for existing confirmed sessions on that date
    const { data: sessions } = await supabase
      .from("appointments")
      .select("id, time, user_name, topic")
      .eq("mentor_email", mentorEmail)
      .eq("date", date)
      .eq("status", "confirmed");

    if (sessions && sessions.length > 0) {
      return res.status(400).json({
        error:    "You have confirmed sessions on this date",
        sessions: sessions,
        message:  `You have ${sessions.length} confirmed session(s) on ${date}. Cancel them first or choose a different date.`,
      });
    }

    // Get mentor ID
    const { data: mentor } = await supabase
      .from("mentors")
      .select("id")
      .eq("email", mentorEmail)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    // Add day off (upsert to prevent duplicates)
    const { error: insertErr } = await supabase
      .from("mentor_day_offs")
      .upsert({
        mentor_id:  mentor.id,
        date:       date,
        reason:     reason || null,
        created_at: new Date().toISOString(),
      }, { onConflict: "mentor_id,date" });

    if (insertErr) throw insertErr;

    res.json({
      success: true,
      message: `Day off scheduled for ${date}. No bookings will be accepted on this day.`,
    });
  } catch (err) {
    console.error("[mentorSchedule] day-off/add error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/mentor-schedule/day-off/remove ───────────────
router.delete("/day-off/remove", async (req, res) => {
  try {
    const { mentorEmail, date } = req.body;

    if (!mentorEmail || !date) {
      return res.status(400).json({ error: "mentorEmail and date required" });
    }

    const { data: mentor } = await supabase
      .from("mentors")
      .select("id")
      .eq("email", mentorEmail)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    await supabase
      .from("mentor_day_offs")
      .delete()
      .eq("mentor_id", mentor.id)
      .eq("date", date);

    res.json({ success: true, message: `Day off removed for ${date}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/mentor-schedule/day-off/list ────────────────────
router.get("/day-off/list", async (req, res) => {
  try {
    const { mentorEmail } = req.query;
    if (!mentorEmail) return res.status(400).json({ error: "mentorEmail required" });

    const { data: mentor } = await supabase
      .from("mentors")
      .select("id")
      .eq("email", mentorEmail)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    const today = new Date().toISOString().split("T")[0];

    const { data: dayOffs } = await supabase
      .from("mentor_day_offs")
      .select("date, reason, created_at")
      .eq("mentor_id", mentor.id)
      .gte("date", today)
      .order("date", { ascending: true });

    res.json({ dayOffs: dayOffs || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/mentor-schedule/day-off/check ───────────────────
// Called by MentorsPage before showing slots — checks if date is blocked
router.get("/day-off/check", async (req, res) => {
  try {
    const { mentorId, date } = req.query;
    if (!mentorId || !date) return res.status(400).json({ error: "mentorId and date required" });

    const { data } = await supabase
      .from("mentor_day_offs")
      .select("date, reason")
      .eq("mentor_id", mentorId)
      .eq("date", date)
      .maybeSingle();

    res.json({ isDayOff: !!data, reason: data?.reason || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;