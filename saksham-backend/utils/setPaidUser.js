// utils/setPaidUser.js
// Run this from your backend to mark a user as paid after payment is confirmed
// Usage: node utils/setPaidUser.js <userUid> <true|false>
//
// In production, call setPaidClaim() from your payment webhook handler
// (Razorpay, Stripe, etc.) after successful payment confirmation

const admin = require('firebase-admin');
const serviceAccount = require('../serviceAccountKey.json');

if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

/**
 * Set or remove paid status for a user
 * @param {string} uid - Firebase user UID
 * @param {boolean} isPaid - true to grant paid access, false to revoke
 */
async function setPaidClaim(uid, isPaid = true) {
  try {
    await admin.auth().setCustomUserClaims(uid, { paid: isPaid });
    console.log(`✅ User ${uid} paid status set to: ${isPaid}`);

    // Also update Firestore for easy querying
    await admin.firestore().collection('users').doc(uid).set({
      isPaid,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });

    console.log(`✅ Firestore record updated for ${uid}`);
  } catch (error) {
    console.error(`❌ Failed to set paid claim for ${uid}:`, error);
    throw error;
  }
}

// ─── Webhook handler example (Razorpay) ──────────────────────────────────
// Add this route to your server.js when you integrate payments:
//
// app.post('/api/payment/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
//   try {
//     // Verify Razorpay webhook signature here
//     const { payload } = req.body;
//     const { uid, plan } = payload.payment.entity.notes;
//
//     await setPaidClaim(uid, true);
//
//     // Set expiry in Firestore
//     const expiry = new Date();
//     expiry.setMonth(expiry.getMonth() + 1);
//     await admin.firestore().collection('users').doc(uid).set({
//       plan,
//       paidUntil: expiry,
//     }, { merge: true });
//
//     res.json({ success: true });
//   } catch {
//     res.status(500).json({ error: 'Webhook processing failed' });
//   }
// });

// CLI usage
if (require.main === module) {
  const [,, uid, paidStr] = process.argv;
  if (!uid) {
    console.error('Usage: node utils/setPaidUser.js <uid> <true|false>');
    process.exit(1);
  }
  setPaidClaim(uid, paidStr !== 'false').then(() => process.exit(0));
}

module.exports = { setPaidClaim };