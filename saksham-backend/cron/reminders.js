/**
 * cron/reminders.js — Session Reminder Emails (24hr + 15min before)
 *
 * Trigger: every 5 minutes (checks for sessions needing reminders)
 * Emails sent via Brevo SMTP
 *
 * Env vars needed:
 *   BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_USER, BREVO_SMTP_PASS
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *   FRONTEND_URL
 */

const cron       = require("node-cron");
const nodemailer = require("nodemailer");
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const transporter = nodemailer.createTransport({
  host:   process.env.BREVO_SMTP_HOST,
  port:   Number(process.env.BREVO_SMTP_PORT) || 587,
  secure: false,
  auth: { user: process.env.BREVO_SMTP_USER, pass: process.env.BREVO_SMTP_PASS },
  pool:   true,
  maxConnections: 5,
});

const fromAddress = `HealHub <${process.env.BREVO_SMTP_USER}>`;

// In-memory set to prevent duplicate reminders in same process restart
const sentReminders = new Set();

const buildReminderEmailHtml = ({ type, userName, mentorName, date, time, topic, sessionUrl }) => {
  const is24h    = type === "24h";
  const timeLabel = is24h ? "tomorrow" : "in 15 minutes";
  const icon     = is24h ? "📅" : "⏰";
  const bgColor  = is24h ? "#e8eaf6" : "#fff3e0";
  const accentColor = is24h ? "#3949ab" : "#e65100";

  return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
    <body style="font-family:Arial,sans-serif;background:#f5f5f5;margin:0;padding:20px;">
      <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.1);">
        <div style="background:${bgColor};padding:24px;text-align:center;">
          <div style="font-size:3rem;">${icon}</div>
          <h2 style="color:${accentColor};margin:8px 0 4px;font-size:1.3rem;">Session Reminder</h2>
          <p style="color:#666;font-size:.9rem;margin:0;">Your session is ${timeLabel}!</p>
        </div>
        <div style="padding:24px;">
          <p style="color:#1a1a2e;">Hi <strong>${userName}</strong>,</p>
          <p style="color:#555;line-height:1.6;">This is a reminder for your upcoming session with <strong>${mentorName}</strong>.</p>
          <div style="background:#f8f9ff;border-radius:12px;padding:16px;margin:20px 0;border-left:4px solid ${accentColor};">
            <div style="display:flex;gap:12px;margin-bottom:8px;"><span>📅</span><span><strong>Date:</strong> ${date}</span></div>
            <div style="display:flex;gap:12px;margin-bottom:8px;"><span>⏰</span><span><strong>Time:</strong> ${time}</span></div>
            <div style="display:flex;gap:12px;"><span>💬</span><span><strong>Topic:</strong> ${topic}</span></div>
          </div>
          ${is24h ? `
          <div style="background:#e8f5e9;border-radius:10px;padding:14px;margin-bottom:20px;font-size:.85rem;color:#2e7d32;">
            <strong>💡 Getting ready:</strong>
            <ul style="margin:8px 0 0;padding-left:20px;line-height:1.8;">
              <li>Find a quiet, private space</li>
              <li>Test your camera and microphone</li>
              <li>Have a notepad ready</li>
              <li>Log in 5 minutes early</li>
            </ul>
          </div>` : `
          <div style="background:#fff3e0;border-radius:10px;padding:14px;margin-bottom:20px;font-size:.85rem;color:#e65100;">
            <strong>⏰ Your session starts in 15 minutes!</strong><br>
            Please join now to ensure a smooth start.
          </div>`}
          <div style="text-align:center;">
            <a href="${sessionUrl || process.env.FRONTEND_URL + '/community'}" style="display:inline-block;padding:14px 32px;background:${accentColor};color:#fff;border-radius:10px;text-decoration:none;font-weight:700;font-size:.95rem;">
              ${is24h ? "View Session Details →" : "Join Session Now →"}
            </a>
          </div>
          <p style="color:#aaa;font-size:.78rem;margin-top:20px;text-align:center;">
            To cancel (15% fee applies within 12 hours of session), visit your session details.
          </p>
        </div>
        <div style="background:#f8f9ff;padding:16px;text-align:center;font-size:.78rem;color:#aaa;">
          HealHub — Your Wellness Partner 💙
        </div>
      </div>
    </body>
    </html>
  `;
};

const buildMentorReminderHtml = ({ type, mentorName, userName, date, time, topic }) => {
  const is24h = type === "24h";
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;box-shadow:0 4px 20px rgba(0,0,0,.1);">
      <h2 style="color:#3949ab;">${is24h ? "📅 Upcoming Session Tomorrow" : "⏰ Session in 15 Minutes"}</h2>
      <p>Hi <strong>${mentorName}</strong>,</p>
      <p style="color:#555;">Reminder: You have a session with <strong>${userName}</strong> ${is24h ? "tomorrow" : "starting in 15 minutes"}.</p>
      <div style="background:#f8f9ff;border-radius:10px;padding:14px;margin:16px 0;">
        <p><strong>Date:</strong> ${date}</p>
        <p><strong>Time:</strong> ${time}</p>
        <p><strong>Topic:</strong> ${topic}</p>
      </div>
      <a href="${process.env.FRONTEND_URL}/mentordashboard" style="display:inline-block;padding:12px 28px;background:#3949ab;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;">
        ${is24h ? "View Sessions →" : "Open Dashboard →"}
      </a>
    </div>
  `;
};

// ── Reminder job — runs every 5 minutes ──────────────────────
cron.schedule("*/5 * * * *", async () => {
  try {
    const now  = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const in20m = new Date(now.getTime() + 20 * 60 * 1000);
    const in10m = new Date(now.getTime() + 10 * 60 * 1000);

    // Fetch all upcoming confirmed sessions
    const { data: sessions, error } = await supabase
      .from("appointments")
      .select("id, user_name, user_email, mentor_name, mentor_email, date, time, topic, total_paid")
      .eq("status", "confirmed")
      .gte("date", now.toISOString().split("T")[0])
      .order("date", { ascending: true })
      .order("time", { ascending: true });

    if (error || !sessions?.length) return;

    for (const session of sessions) {
      const sessionDateTime = new Date(`${session.date}T${session.time}`);
      const diffMs = sessionDateTime - now;
      const diffHrs = diffMs / (1000 * 60 * 60);

      // 24-hour reminder (between 23.5h and 24.5h from now)
      const key24h = `24h_${session.id}`;
      if (diffHrs > 23.5 && diffHrs <= 24.5 && !sentReminders.has(key24h)) {
        sentReminders.add(key24h);
        const timeStr = session.time.slice(0, 5);

        // Email user
        try {
          await transporter.sendMail({
            from:    fromAddress,
            to:      session.user_email,
            subject: `📅 Session reminder: ${session.mentor_name} tomorrow at ${timeStr}`,
            html:    buildReminderEmailHtml({ type: "24h", userName: session.user_name || session.user_email, mentorName: session.mentor_name, date: session.date, time: timeStr, topic: session.topic }),
          });
        } catch (e) { console.error("[reminders] 24h user email:", e.message); }

        // Email mentor
        try {
          await transporter.sendMail({
            from:    fromAddress,
            to:      session.mentor_email,
            subject: `📅 Session reminder: ${session.user_name || session.user_email} tomorrow at ${timeStr}`,
            html:    buildMentorReminderHtml({ type: "24h", mentorName: session.mentor_name, userName: session.user_name || session.user_email, date: session.date, time: timeStr, topic: session.topic }),
          });
        } catch (e) { console.error("[reminders] 24h mentor email:", e.message); }

        // In-app notifications
        await supabase.from("mentor_notifications").insert([
          { recipient: session.user_email,   type: "session_reminder_24h", title: "Session Tomorrow 📅", message: `Your session with ${session.mentor_name} is tomorrow at ${timeStr}. Check your email for details.`, data: JSON.stringify({ appointmentId: session.id }) },
          { recipient: session.mentor_email, type: "session_reminder_24h", title: "Session Tomorrow 📅", message: `You have a session with ${session.user_name || session.user_email} tomorrow at ${timeStr}.`, data: JSON.stringify({ appointmentId: session.id }) },
        ]);

        console.log(`[reminders] ✅ 24h reminder sent for session ${session.id}`);
      }

      // 15-minute reminder (between 10 and 20 minutes from now)
      const key15m = `15m_${session.id}`;
      if (diffMs > 10 * 60 * 1000 && diffMs <= 20 * 60 * 1000 && !sentReminders.has(key15m)) {
        sentReminders.add(key15m);
        const timeStr = session.time.slice(0, 5);

        // Email user
        try {
          await transporter.sendMail({
            from:    fromAddress,
            to:      session.user_email,
            subject: `⏰ Your session with ${session.mentor_name} starts in 15 minutes!`,
            html:    buildReminderEmailHtml({ type: "15m", userName: session.user_name || session.user_email, mentorName: session.mentor_name, date: session.date, time: timeStr, topic: session.topic }),
          });
        } catch (e) { console.error("[reminders] 15m user email:", e.message); }

        // Email mentor
        try {
          await transporter.sendMail({
            from:    fromAddress,
            to:      session.mentor_email,
            subject: `⏰ Your session with ${session.user_name || session.user_email} starts in 15 minutes!`,
            html:    buildMentorReminderHtml({ type: "15m", mentorName: session.mentor_name, userName: session.user_name || session.user_email, date: session.date, time: timeStr, topic: session.topic }),
          });
        } catch (e) { console.error("[reminders] 15m mentor email:", e.message); }

        // In-app notifications
        await supabase.from("mentor_notifications").insert([
          { recipient: session.user_email,   type: "session_reminder_15m", title: "Session in 15 Minutes ⏰", message: `Your session with ${session.mentor_name} starts at ${timeStr}. Join from your sessions panel now!`, data: JSON.stringify({ appointmentId: session.id }) },
          { recipient: session.mentor_email, type: "session_reminder_15m", title: "Session in 15 Minutes ⏰", message: `Your session with ${session.user_name || session.user_email} starts at ${timeStr}. Open your dashboard!`, data: JSON.stringify({ appointmentId: session.id }) },
        ]);

        // Mark chat session as active
        await supabase.from("chat_sessions")
          .update({ status: "active", started_at: new Date().toISOString() })
          .eq("appointment_id", session.id);

        console.log(`[reminders] ✅ 15m reminder sent for session ${session.id}`);
      }
    }
  } catch (err) {
    console.error("[reminders] Job error:", err.message);
  }
});

// Clean up sentReminders set every 24 hours to prevent memory leak
cron.schedule("0 0 * * *", () => {
  sentReminders.clear();
  console.log("[reminders] Cleared sentReminders set");
});

console.log("[reminders] Cron job started (every 5 minutes)");
module.exports = {};