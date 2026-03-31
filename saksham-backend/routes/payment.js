/**
 * backend/routes/payment.js
 *
 * POST /api/payment/create-order        — create Razorpay order for session booking
 * POST /api/payment/verify              — verify payment signature (ONLY source of truth)
 * POST /api/payment/confirm-session     — mark session as completed (User or Cron)
 * POST /api/payment/cancel              — cancel session (User)
 * POST /api/payment/create-penalty-order — banned mentor restoration fee
 * POST /api/payment/penalty-pay         — verify penalty payment
 * POST /api/payment/webhook             — Razorpay webhook for async events
 *
 * Security: All payment success is verified on the server via HMAC signature.
 * The frontend NEVER decides if a payment succeeded.
 */

const express  = require("express");
const crypto   = require("crypto");
const Razorpay = require("razorpay");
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

const PLATFORM_FEE = 10; // ₹10 charged to user on top of mentor price

// ── Helper: verify Razorpay signature ────────────────────────
function verifySignature(orderId, paymentId, signature) {
  const body     = `${orderId}|${paymentId}`;
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest("hex");
  return expected === signature;
}

// ── POST /api/payment/create-order ───────────────────────────
router.post("/create-order", async (req, res) => {
  try {
    const { mentorId, mentorEmail, userEmail, date, time, topic, message, sessionPrice } = req.body;

    if (!mentorId || !userEmail || !date || !time) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const totalAmount = (parseInt(sessionPrice, 10) + PLATFORM_FEE) * 100; // paise

    const order = await razorpay.orders.create({
      amount:   totalAmount,
      currency: "INR",
      receipt:  `healhub_${Date.now()}`,
      notes: {
        mentorId,
        mentorEmail,
        userEmail,
        date,
        time,
        topic: topic?.slice(0, 200) || "",
      },
    });

    // Create pending payment record
    await supabase.from("payments").insert({
      razorpay_order_id: order.id,
      user_email:        userEmail,
      mentor_email:      mentorEmail,
      amount:            totalAmount / 100,
      status:            "pending",
      created_at:        new Date().toISOString(),
    });

    res.json({ orderId: order.id, amount: totalAmount, currency: "INR" });
  } catch (err) {
    console.error("[payment] create-order error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/payment/verify ─────────────────────────────────
router.post("/verify", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      mentorId,
      mentorEmail,
      userEmail,
      userName,
      userPhone,
      date,
      time,
      topic,
      message,
      sessionPrice,
    } = req.body;

    // ✅ SERVER-SIDE signature verification (never trust frontend)
    if (!verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      console.warn("[payment] Signature mismatch for order:", razorpay_order_id);
      return res.status(400).json({ error: "Payment verification failed" });
    }

    // Fetch mentor to get current commission tier
    const { data: mentor } = await supabase
      .from("mentors")
      .select("id, full_name, rating, total_reviews, session_price")
      .eq("id", mentorId)
      .single();

    if (!mentor) return res.status(404).json({ error: "Mentor not found" });

    const r = parseFloat(mentor.rating) || 0;
    const n = parseInt(mentor.total_reviews, 10) || 0;
    const commissionPct = (n >= 10 && r < 2) ? 55 : (n >= 3 && r >= 4.5) ? 75 : 65;
    const mentorPayout  = Math.floor(parseInt(sessionPrice, 10) * commissionPct / 100);

    // Create video room for this appointment
    let videoRoomId = null;
    try {
      const jwt   = require("jsonwebtoken");
      const axios = require("axios");
      const svcTok = jwt.sign(
        { apikey: process.env.VIDEOSDK_API_KEY, permissions: ["allow_join", "allow_mod"], version: 2 },
        process.env.VIDEOSDK_SECRET_KEY,
        { algorithm: "HS256", expiresIn: "2h" }
      );
      const roomRes = await axios.post(
        "https://api.videosdk.live/v2/rooms",
        {},
        { headers: { Authorization: svcTok } }
      );
      videoRoomId = roomRes.data.roomId;
    } catch (_) {
      console.warn("[payment] Could not create video room — will retry on session start");
    }

    // Create confirmed appointment
    const { data: appointment } = await supabase.from("appointments").insert({
      mentor_id:           mentorId,
      mentor_email:        mentorEmail,
      mentor_name:         mentor.full_name,
      user_email:          userEmail,
      user_name:           userName || userEmail,
      user_phone:          userPhone || null,
      date,
      time,
      topic,
      message:             message || null,
      status:              "confirmed",
      session_price:       parseInt(sessionPrice, 10),
      mentor_payout:       mentorPayout,
      platform_fee:        PLATFORM_FEE,
      video_room_id:       videoRoomId,
      razorpay_order_id:   razorpay_order_id,
      razorpay_payment_id: razorpay_payment_id,
      created_at:          new Date().toISOString(),
    }).select().single();

    // Update payment record
    await supabase.from("payments").update({
      status:              "paid",
      razorpay_payment_id,
      razorpay_signature,
    }).eq("razorpay_order_id", razorpay_order_id);

    // Update mentor wallet
    await supabase.rpc("increment_mentor_wallet", {
      p_mentor_id:     mentorId,
      p_session_price: parseInt(sessionPrice, 10),
      p_payout:        mentorPayout,
    });

    // Notify mentor
    await supabase.from("mentor_notifications").insert({
      recipient:  mentorEmail,
      type:       "new_booking",
      title:      "📅 New Session Booked!",
      message:    `${userName || userEmail} booked a session on ${date} at ${time}. Topic: ${topic}`,
      is_read:    false,
      created_at: new Date().toISOString(),
    });

    res.json({
      success:       true,
      appointmentId: appointment?.id,
      videoRoomId,
    });
  } catch (err) {
    console.error("[payment] verify error:", err.message);
    res.status(500).json({ error: err.message });
  }
});


// ── NEW: POST /api/payment/confirm-session ───────────────────
// Handles BOTH Admin (Free) and Paid sessions when they are completed.
router.post("/confirm-session", async (req, res) => {
  try {
    const { appointmentId, userEmail, autoConfirmed } = req.body;

    if (!appointmentId) {
      return res.status(400).json({ error: "Missing appointmentId" });
    }

    const { data: appointment, error } = await supabase
      .from("appointments")
      .update({
        session_confirmed_by_user: true,
        status: "completed" 
      })
      .eq("id", appointmentId)
      .select()
      .single();

    if (error) throw error;

    console.log(`[payment] Session ${appointmentId} confirmed. Auto: ${!!autoConfirmed}`);
    
    return res.json({ 
      success: true, 
      message: "Session confirmed and marked as completed.",
      appointment 
    });

  } catch (err) {
    console.error("[payment] confirm-session error:", err.message);
    return res.status(500).json({ error: "Internal server error during confirmation" });
  }
});


// ── NEW: POST /api/payment/cancel ────────────────────────────
// Handles User cancellation via the frontend button.
router.post("/cancel", async (req, res) => {
  try {
    const { appointmentId, userEmail } = req.body;
    if (!appointmentId) return res.status(400).json({ error: "Missing appointmentId" });

    // Fetch appointment
    const { data: apt } = await supabase.from("appointments").select("*").eq("id", appointmentId).single();
    if (!apt) return res.status(404).json({ error: "Appointment not found" });

    // Safety checks
    if (apt.status === 'completed' || apt.status === 'completed_with_feedback') {
        return res.status(400).json({ error: "Cannot cancel a completed session" });
    }

    // Calculate refund based on time until session (mirrors frontend calcCancellationRefund)
    const sessionDateTime = new Date(`${apt.date}T${apt.time}`);
    const hoursUntil = (sessionDateTime - new Date()) / (1000 * 60 * 60);
    
    let refundAmount = 0;
    if (apt.session_price > 0) {
      if (hoursUntil > 12) {
        refundAmount = Math.floor(apt.session_price * 0.85); // 85% Early cancel
      } else {
        refundAmount = Math.floor(apt.session_price * 0.30); // 30% Late cancel
      }
    }

    // Update appointment status to cancelled_by_user
    const { error } = await supabase
      .from("appointments")
      .update({
        status: "cancelled_by_user",
        refund_amount: refundAmount,
        refund_status: refundAmount > 0 ? "processing" : "na"
      })
      .eq("id", appointmentId);

    if (error) throw error;

    // Close the chat session if it exists
    await supabase.from("chat_sessions")
      .update({ status: "closed", ended_at: new Date().toISOString() })
      .eq("appointment_id", appointmentId);
    
    console.log(`[payment] Session ${appointmentId} cancelled by user. Refund: ₹${refundAmount}`);
    res.json({ success: true, refundAmount });
  } catch (err) {
    console.error("[payment] cancel error:", err.message);
    res.status(500).json({ error: err.message });
  }
});


// ── POST /api/payment/create-penalty-order ───────────────────
router.post("/create-penalty-order", async (req, res) => {
  try {
    const { mentorEmail } = req.body;
    const { data: mentor } = await supabase
      .from("mentors").select("full_name, is_banned").eq("email", mentorEmail).single();

    if (!mentor?.is_banned) return res.status(400).json({ error: "Account is not banned" });

    const order = await razorpay.orders.create({
      amount:   100000, // ₹1,000 in paise
      currency: "INR",
      receipt:  `penalty_${Date.now()}`,
      notes:    { mentorEmail, type: "ban_penalty" },
    });

    res.json({ orderId: order.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/payment/penalty-pay ─────────────────────────────
router.post("/penalty-pay", async (req, res) => {
  try {
    const { mentorEmail, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return res.status(400).json({ error: "Signature mismatch" });
    }

    await supabase.from("mentors").update({
      is_banned:  false,
      ban_reason: null,
      banned_at:  null,
      is_active:  true,
    }).eq("email", mentorEmail);

    await supabase.from("payments").insert({
      razorpay_order_id,
      razorpay_payment_id,
      user_email: mentorEmail,
      amount:     1000,
      status:     "paid",
      created_at: new Date().toISOString(),
    });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/payment/webhook ──────────────────────────────────
// Razorpay sends async events here — do NOT expose this URL publicly without secret
router.post("/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    try {
      const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (webhookSecret) {
        const signature = req.headers["x-razorpay-signature"];
        const expected  = crypto
          .createHmac("sha256", webhookSecret)
          .update(req.body)
          .digest("hex");
        if (signature !== expected) {
          return res.status(400).json({ error: "Invalid webhook signature" });
        }
      }

      const event = JSON.parse(req.body.toString());
      console.log("[webhook] event:", event.event);

      if (event.event === "payment.captured") {
        const { order_id, id: payment_id } = event.payload.payment.entity;
        await supabase.from("payments")
          .update({ status: "paid", razorpay_payment_id: payment_id })
          .eq("razorpay_order_id", order_id)
          .eq("status", "pending");
      }

      if (event.event === "refund.created") {
        const { order_id } = event.payload.refund.entity;
        await supabase.from("payments")
          .update({ status: "refunded" })
          .eq("razorpay_order_id", order_id);
      }

      res.json({ received: true });
    } catch (err) {
      console.error("[webhook] error:", err.message);
      res.status(500).json({ error: err.message });
    }
  }
);

module.exports = router;