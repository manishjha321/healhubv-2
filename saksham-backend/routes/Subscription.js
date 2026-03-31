/**
 * HealHub Subscription Routes — /api/subscription/*
 * ═══════════════════════════════════════════════════
 * Handles ₹35/month Plus plan via Razorpay.
 * Separate from mentor payment routes (/api/payment/*).
 *
 * Routes:
 *   POST /create-order  → Create Razorpay order (auth required)
 *   POST /verify        → Verify signature + grant access (auth required)
 *   GET  /status        → Check subscription status (auth required)
 *   POST /webhook       → Razorpay server-to-server callback (NO auth)
 */

const express  = require('express');
const crypto   = require('crypto');
const Razorpay = require('razorpay');

module.exports = function createSubscriptionRoutes({
  grantPaidAccess,
  revokePaidAccess,
  requireAuth,
  db,
  admin,
}) {
  const router = express.Router();

  const razorpay = new Razorpay({
    key_id    : process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });

  // ─── WEBHOOK — no auth (Razorpay calls this server-to-server) ──────────
  router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (webhookSecret) {
      const receivedSig = req.headers['x-razorpay-signature'];
      const body        = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      const expectedSig = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');

      if (receivedSig !== expectedSig) {
        console.warn('Subscription webhook signature mismatch');
        return res.status(400).json({ error: 'Invalid signature.' });
      }
    }

    try {
      const event  = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const entity = event?.payload?.subscription?.entity || event?.payload?.payment?.entity;
      const uid    = entity?.notes?.uid;
      const type   = entity?.notes?.type;

      // Only handle subscription events (not mentor bookings)
      if (uid && type === 'subscription') {
        const evt = event.event;

        if (evt === 'payment.failed') {
          console.log(`Webhook: payment failed for ${uid}`);
          await db.collection('payments').add({
            uid,
            paymentId: entity?.id || 'unknown',
            type     : 'subscription',
            status   : 'failed',
            event    : evt,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        }

        if (evt === 'refund.created' || evt === 'refund.processed') {
          await revokePaidAccess(uid);
          console.log(`Webhook: revoked subscription for ${uid} (${evt})`);
        }
      }
      return res.json({ received: true });
    } catch (err) {
      console.error('Subscription webhook error:', err.message);
      return res.status(500).json({ error: 'Webhook processing failed.' });
    }
  });

  // ─── All routes below require authentication ───────────────────────────
  router.use(requireAuth);

  // ─── CREATE ORDER ──────────────────────────────────────────────────────
  router.post('/create-order', async (req, res) => {
    try {
      // Block test-mode payments in production
      if (process.env.NODE_ENV === 'production' && process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) {
        return res.status(503).json({
          error: 'Payments are being set up. Plus subscriptions will be available very soon! 💙',
          comingSoon: true,
        });
      }

      // Prevent double-purchase
      const userDoc = await db.collection('users').doc(req.user.uid).get();
      if (userDoc.exists) {
        const data = userDoc.data();
        if (data.isPaid && data.paidUntil && Date.now() < data.paidUntil) {
          const daysLeft = Math.ceil((data.paidUntil - Date.now()) / (1000 * 60 * 60 * 24));
          return res.status(400).json({
            error      : `You already have an active subscription (${daysLeft} days left).`,
            alreadyPaid: true,
            daysLeft,
          });
        }
      }

      const order = await razorpay.orders.create({
        amount  : 3500,
        currency: 'INR',
        receipt : `sub_${req.user.uid.slice(0, 20)}_${Date.now().toString(36)}`,
        notes   : {
          uid : req.user.uid,
          plan: 'plus_monthly',
          type: 'subscription',
        },
      });

      return res.json({
        orderId : order.id,
        amount  : order.amount,
        currency: order.currency,
        key     : process.env.RAZORPAY_KEY_ID,
      });
    } catch (err) {
      console.error('Subscription create-order error:', err);
      return res.status(500).json({ error: 'Failed to create order. Please try again.' });
    }
  });

  // ─── VERIFY PAYMENT ───────────────────────────────────────────────────
  router.post('/verify', async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, error: 'Missing payment details.' });
    }

    // Block test-mode verification in production
    if (process.env.NODE_ENV === 'production' && process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')) {
      return res.status(503).json({ success: false, error: 'Payments are being set up.' });
    }

    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSig !== razorpay_signature) {
      console.warn('Subscription signature mismatch', { uid: req.user.uid });
      return res.status(400).json({ success: false, error: 'Payment verification failed.' });
    }

    try {
      const paidUntil = await grantPaidAccess(req.user.uid, razorpay_payment_id);

      await db.collection('payments').add({
        uid      : req.user.uid,
        orderId  : razorpay_order_id,
        paymentId: razorpay_payment_id,
        amount   : 3500,
        currency : 'INR',
        type     : 'subscription',
        plan     : 'plus_monthly',
        status   : 'success',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      return res.json({
        success  : true,
        paidUntil,
        message  : 'Welcome to HealHub Plus! 💚',
      });
    } catch (err) {
      console.error('Subscription verify error:', err.message);
      return res.status(500).json({
        success: false,
        error  : 'Payment recorded but activation failed. Please contact support.',
      });
    }
  });

  // ─── SUBSCRIPTION STATUS ──────────────────────────────────────────────
  router.get('/status', async (req, res) => {
    try {
      const userDoc = await db.collection('users').doc(req.user.uid).get();
      if (!userDoc.exists) return res.json({ isPaid: false, subscription: null });

      const data      = userDoc.data();
      const isPaid    = data.isPaid === true;
      const paidUntil = data.paidUntil || null;
      const daysLeft  = paidUntil
        ? Math.max(0, Math.ceil((paidUntil - Date.now()) / (1000 * 60 * 60 * 24)))
        : 0;

      return res.json({
        isPaid,
        subscription: isPaid ? {
          paidUntil,
          paidUntilReadable: new Date(paidUntil).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'long', year: 'numeric',
          }),
          daysLeft,
          expiringSoon: daysLeft <= 3,
          status      : data.subscriptionStatus || 'active',
        } : null,
      });
    } catch (err) {
      console.error('Subscription status error:', err.message);
      return res.status(500).json({ error: 'Failed to fetch status.' });
    }
  });

  return router;
};