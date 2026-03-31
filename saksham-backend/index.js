/**
 * HealHub Backend — server.js
 * ============================================================
 * AI Routes:
 *  POST /api/quick-note/analyze   → Groq (Llama 4 Scout)
 *  POST /api/diary/analyze        → Groq (Llama 4 Scout)
 *  POST /api/report/generate      → DeepSeek Direct V3.2
 *  GET  /api/report/mood-trend    → Fetches mood data for trend graph
 *  POST /api/chat                 → Groq (free) / DeepSeek (paid)
 *  GET  /api/usage                → per-user limit status
 *  POST /api/notifications/token  → Save FCM push token
 *
 * Mentor System Routes (ADDED):
 *  POST /api/payment/create-order      → Razorpay order for mentor booking
 *  POST /api/payment/verify            → Verify + confirm appointment
 *  POST /api/payment/confirm-session   → User confirms session → payout
 *  POST /api/payment/cancel            → Cancel appointment + refund
 *  POST /api/payment/create-penalty-order → Banned mentor penalty
 *  POST /api/payment/penalty-pay       → Unban after penalty payment
 *  POST /api/reports/file              → Report a mentor (1 per session)
 *  GET  /api/reports/status            → Check report status
 *  POST /api/reports/admin-review      → Admin resolves report
 *  POST /api/mentor-application/notify-admin → Notify admin of new application
 *  GET  /api/mentor-application/status → Applicant checks own status
 *
 * Cron Jobs (ADDED — auto-start on server boot):
 *  autoConfirm.js  → every 5min: auto-confirm sessions after 1hr
 *  reminders.js    → every 5min: 24hr + 15min reminder emails
 *  banCheck.js     → daily 2AM: auto-ban audit + message cleanup
 *
 * Subscription:
 *  - 28-day expiry checked on every authenticated request
 *  - Auto-revokes paid claim when expired
 *  - grantPaidAccess() called from Razorpay verify route
 *
 * Cross-session memory:
 *  - Paid users: sessionSummary saved to Firestore, loaded on chat init
 *  - Free users: sessionStorage only (clears on tab close)
 *
 * Free Limits (enforced server-side):
 *  - Quick Notes  : 30/month
 *  - Diary Insight: 1/day
 *  - Saksham Chat : 5 messages/day AND 800 input tokens/day
 *  - Report       : 1 lifetime
 *  - Diary View   : last 10 entries
 *
 * ─── RAZORPAY INTEGRATION POINTS ────────────────────────────────────────
 * Search "RAZORPAY" in this file for all hooks.
 * On payment success → call grantPaidAccess(uid, paymentId)
 * On cancellation   → call revokePaidAccess(uid)
 * ─────────────────────────────────────────────────────────────────────────
 */

const express        = require('express');
const cors           = require('cors');
require('dotenv').config();

const fetch = (...args) => import('node-fetch').then(({ default: f }) => f(...args));

// ═══════════════════════════════════════════════════════════════════════════
// STRUCTURED LOGGER
// ─── SENTRY INTEGRATION ───────────────────────────────────────────────────
// const Sentry = require('@sentry/node');
// if (process.env.SENTRY_DSN) {
//   Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0.2 });
// }

const isProd = process.env.NODE_ENV === 'production';

const logger = {
  info : (msg, meta = {}) => isProd
    ? console.log(JSON.stringify({ level: 'info',  msg, ...meta, ts: new Date().toISOString() }))
    : console.log(`[36m[INFO][0m  ${msg}`, Object.keys(meta).length ? meta : ''),
  warn : (msg, meta = {}) => isProd
    ? console.warn(JSON.stringify({ level: 'warn',  msg, ...meta, ts: new Date().toISOString() }))
    : console.warn(`[33m[WARN][0m  ${msg}`, Object.keys(meta).length ? meta : ''),
  error: (msg, meta = {}) => {
    isProd
      ? console.error(JSON.stringify({ level: 'error', msg, ...meta, ts: new Date().toISOString() }))
      : console.error(`[31m[ERROR][0m ${msg}`, Object.keys(meta).length ? meta : '');
    // if (process.env.SENTRY_DSN && meta.err) Sentry.captureException(meta.err);
  },
};

const { Resend }     = require('resend');
const admin          = require('firebase-admin');
//const serviceAccount = require('./serviceAccountKey.json');
const serviceAccount = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON
  ? JSON.parse(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON)
  : require('./serviceAccountKey.json');

admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db     = admin.firestore();
const resend = new Resend(process.env.RESEND_API_KEY);

// ── ADDED: Mentor system route modules ────────────────────────────────────
// Each file is self-contained with its own Supabase client.
// They only use Firebase Admin from here for nothing — fully independent.
const paymentRoutes   = require('./routes/payment');
const reportRoutes    = require('./routes/reports');
const mentorAppRoutes = require('./routes/mentorApplication');
const linkedinAuth   = require('./routes/auth/linkedin');
const videoSDK       = require('./routes/videoSDK');
const mentorAccount  = require('./routes/mentorAccount');
const createSubscriptionRoutes = require('./routes/Subscription');
// ── END ADDED ─────────────────────────────────────────────────────────────

const app  = express();
const port = process.env.PORT || 5000;

// ─── CORS ──────────────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000')
  .split(',').map(o => o.trim());

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error(`CORS: ${origin} not allowed`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '64kb' }));

// ─── Request logger ────────────────────────────────────────────────────────
app.use((req, _res, next) => {
  if (req.path !== '/health')
    logger.info(`${req.method} ${req.path}`, { ip: req.ip });
  next();
});

// ─── Input sanitizer middleware ────────────────────────────────────────────
// ─── Input sanitizer middleware ────────────────────────────────────────────
const sanitizeString = (str) =>
  typeof str === 'string'
    ? str.replace(/<[^>]*>/g, '').trim() 
    : str;
    
const sanitizeBody = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = typeof v === 'string' ? sanitizeString(v)
           : typeof v === 'object' ? sanitizeBody(v)
           : v;
  }
  return out;
};

app.use((req, _res, next) => {
  if (req.body) req.body = sanitizeBody(req.body);
  next();
});

// ─── Health check ──────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({
  status : 'ok',
  uptime : Math.floor(process.uptime()),
  ts     : new Date().toISOString(),
}));

// ═══════════════════════════════════════════════════════════════════════════
// SUBSCRIPTION HELPERS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Grant 28-day paid access.
 * RAZORPAY: Call this inside your /api/payment/verify route after sig check.
 */
const grantPaidAccess = async (uid, paymentId = '') => {
  const paidUntil = Date.now() + 28 * 24 * 60 * 60 * 1000;
  await admin.auth().setCustomUserClaims(uid, { paid: true });
  await db.collection('users').doc(uid).set({
    isPaid            : true,
    paidUntil,
    paidUntilReadable : new Date(paidUntil).toISOString(),
    lastPaymentId     : paymentId,
    subscriptionStatus: 'active',
    subscriptionStart : admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  console.log(`Paid access granted to ${uid} until ${new Date(paidUntil).toDateString()}`);

  try {
    const userDoc  = await db.collection('users').doc(uid).get();
    const fcmToken = userDoc.data()?.fcmToken;
    if (fcmToken) {
      await sendPushNotification(fcmToken, {
        title: 'Welcome to HealHub Plus! 💚',
        body : 'Unlimited Saksham chat, monthly reports, and full diary access — all yours.',
      });
    }
  } catch { /* non-critical */ }

  return paidUntil;
};

/**
 * Revoke paid access. RAZORPAY: Call from webhook on cancellation/failed renewal.
 */
const revokePaidAccess = async (uid) => {
  await admin.auth().setCustomUserClaims(uid, { paid: false });
  await db.collection('users').doc(uid).set({
    isPaid            : false,
    subscriptionStatus: 'cancelled',
    cancelledAt       : admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
  console.log(`Paid access revoked for ${uid}`);
};

// ═══════════════════════════════════════════════════════════════════════════
// AUTH MIDDLEWARE + 28-DAY SUBSCRIPTION EXPIRY CHECK
// ═══════════════════════════════════════════════════════════════════════════
const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  try {
    const decoded = await admin.auth().verifyIdToken(header.split('Bearer ')[1]);
    req.user = decoded;

    try {
      const userDoc = await db.collection('users').doc(decoded.uid).get();
      if (userDoc.exists) {
        const data = userDoc.data();

        if (data.isAdmin === true || decoded.isAdmin === true) {
          req.user = { ...decoded, paid: true, isAdmin: true };
          return next();
        }

        if (decoded.paid === true) {
          const { paidUntil } = data;
          if (paidUntil && Date.now() > paidUntil) {
            await revokePaidAccess(decoded.uid);
            req.user = { ...decoded, paid: false };
            logger.info('Subscription expired — auto-revoked', { uid: decoded.uid });
          }
        }
      }
    } catch { /* Firestore read failed — don't block request */ }

    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
};
// ── Subscription routes (initialized here because it needs helpers defined above)
const subscriptionRoutes = createSubscriptionRoutes({
  grantPaidAccess,
  revokePaidAccess,
  requireAuth,
  db,
  admin,
});

// ═══════════════════════════════════════════════════════════════════════════
// FREE TIER LIMITS
// ═══════════════════════════════════════════════════════════════════════════
const LIMITS = {
  quickNotePerMonth : 15,
  diaryInsightPerDay: 1,
  chatMsgsPerDay    : 10,
  chatTokensPerDay  : 600,
  reportLifetime    : 1,
  diaryViewCount    : 15,
};

const estimateTokens = (text) => Math.ceil((text || '').length / 4);

const CRISIS_WORDS = [
  'suicide', 'suicidal', 'kill myself', 'end my life', 'want to die',
  "don't want to live", 'no reason to live', 'better off dead',
  'self harm', 'self-harm', 'hurt myself', 'cutting myself',
  'overdose', 'jump off', 'hang myself', 'end it all', 'not worth living',
  'slit my wrists', 'take my life',
];
const isCrisis = (text) => CRISIS_WORDS.some(k => (text || '').toLowerCase().includes(k));

const BLOCKED_DOMAINS = [
  'javascript', 'python', 'java', 'html', 'css', 'typescript',
  'algorithm', 'function', 'debug', 'sql', 'database query', 'mongodb',
  'homework', 'assignment', 'calculus', 'math problem', 'physics problem',
  'recipe', 'cooking instructions', 'sports score', 'cricket score',
  'stock price', 'share price', 'write code', 'fix my code', 'build app',
  'make website', 'current news', 'weather forecast',
];
const isDomainBlocked = (text) =>
  BLOCKED_DOMAINS.some(k => (text || '').toLowerCase().includes(k));

// ─── Usage helpers ─────────────────────────────────────────────────────────
const getMonthlyUsage = async (uid, feature) => {
  const month = new Date().toISOString().slice(0, 7);
  const ref   = db.collection('usage').doc(`${uid}_${feature}_${month}`);
  const snap  = await ref.get();
  return { ref, count: snap.exists ? (snap.data().count || 0) : 0 };
};

const getDailyUsage = async (uid, feature) => {
  const today = new Date().toISOString().slice(0, 10);
  const ref   = db.collection('dailyUsage').doc(`${uid}_${feature}_${today}`);
  const snap  = await ref.get();
  return { ref, count: snap.exists ? (snap.data().count || 0) : 0 };
};

const getDailyTokenUsage = async (uid) => {
  const today = new Date().toISOString().slice(0, 10);
  const ref   = db.collection('dailyUsage').doc(`${uid}_chatTokens_${today}`);
  const snap  = await ref.get();
  return { ref, tokens: snap.exists ? (snap.data().inputTokens || 0) : 0 };
};

const getLifetimeReportCount = async (uid) => {
  const snap = await db.collection('users').doc(uid).collection('monthlyReports').get();
  return snap.size;
};

// ─── AI Callers with retry + exponential backoff ─────────────────────────
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const RETRY_DELAYS = [500, 1000, 2000];
const isRetryable  = (status) => status === 429 || status >= 500;

const callGroq = async (messages, maxTokens = 200, attempt = 0) => {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method : 'POST',
      headers: {
        Authorization : `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model      : 'meta-llama/llama-4-scout-17b-16e-instruct',
        messages,
        max_tokens : maxTokens,
        temperature: 0.7,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (isRetryable(res.status) && attempt < RETRY_DELAYS.length) {
        logger.warn(`Groq ${res.status} — retrying in ${RETRY_DELAYS[attempt]}ms`, { attempt: attempt + 1 });
        await sleep(RETRY_DELAYS[attempt]);
        return callGroq(messages, maxTokens, attempt + 1);
      }
      throw new Error(data.error?.message || `Groq error ${res.status}`);
    }
    return data.choices?.[0]?.message?.content || '';
  } catch (err) {
    if (attempt < RETRY_DELAYS.length) {
      logger.warn(`Groq network error — retrying`, { attempt: attempt + 1, err: err.message });
      await sleep(RETRY_DELAYS[attempt]);
      return callGroq(messages, maxTokens, attempt + 1);
    }
    logger.error('Groq failed after all retries', { err: err.message });
    throw err;
  }
};

const callDeepSeek = async (messages, maxTokens = 500, attempt = 0) => {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method : 'POST',
      headers: {
        Authorization : `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer' : process.env.FRONTEND_URL || 'https://healhub.in',
        'X-Title'      : 'HealHub',
      },
      body: JSON.stringify({
        model: 'deepseek/deepseek-chat',
        messages,
        max_tokens : maxTokens,
        temperature: 0.7,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (isRetryable(res.status) && attempt < RETRY_DELAYS.length) {
        logger.warn(`OpenRouter ${res.status} — retrying in ${RETRY_DELAYS[attempt]}ms`, { attempt: attempt + 1 });
        await sleep(RETRY_DELAYS[attempt]);
        return callDeepSeek(messages, maxTokens, attempt + 1);
      }
      throw new Error(data.error?.message || `OpenRouter error ${res.status}`);
    }
    return data.choices?.[0]?.message?.content || '';
  } catch (err) {
    if (attempt < RETRY_DELAYS.length) {
      logger.warn(`OpenRouter network error — retrying`, { attempt: attempt + 1, err: err.message });
      await sleep(RETRY_DELAYS[attempt]);
      return callDeepSeek(messages, maxTokens, attempt + 1);
    }
    logger.error('OpenRouter failed after all retries', { err: err.message });
    throw err;
  }
};

const callGroqWithFallback = async (messages, maxTokens = 200) => {
  try {
    return await callGroq(messages, maxTokens);
  } catch (groqErr) {
    logger.warn('Groq failed — falling back to DeepSeek', { err: groqErr.message });
    try {
      return await callDeepSeek(messages, maxTokens);
    } catch (deepSeekErr) {
      logger.error('Both Groq and DeepSeek failed', { err: deepSeekErr.message });
      throw new Error('AI service temporarily unavailable. Please try again in a moment.');
    }
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// PUSH NOTIFICATIONS (Firebase Cloud Messaging)
// ═══════════════════════════════════════════════════════════════════════════
const sendPushNotification = async (token, { title, body, url = '/' }) => {
  try {
    await admin.messaging().send({
      token,
      notification: { title, body },
      webpush: {
        notification: { title, body, icon: '/logo192.png', badge: '/logo192.png' },
        fcmOptions  : { link: url },
      },
    });
    console.log(`Push sent: "${title}"`);
    return true;
  } catch (err) {
    console.warn(`Push failed (token may be stale): ${err.message}`);
    return false;
  }
};

// ── Save FCM token ────────────────────────────────────────────────────────
app.post('/api/notifications/token', requireAuth, async (req, res) => {
  const { fcmToken } = req.body;
  if (!fcmToken) return res.status(400).json({ error: 'FCM token required.' });
  try {
    await db.collection('users').doc(req.user.uid).set(
      { fcmToken, fcmUpdatedAt: admin.firestore.FieldValue.serverTimestamp() },
      { merge: true }
    );
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to save notification token.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 1 — QUICK NOTE ANALYZE
// ═══════════════════════════════════════════════════════════════════════════
app.post('/api/quick-note/analyze', requireAuth, async (req, res) => {
  const { text } = req.body;
  const uid      = req.user.uid;
  const isPaid   = req.user.paid === true;

  if (!text?.trim()) return res.status(400).json({ error: 'Note text is required.' });

  if (isCrisis(text)) {
    await db.collection('users').doc(uid).collection('quickNotes').add({
      text, mood: 'crisis', insight: 'crisis_detected',
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });
    return res.json({
      insight : "💙 It sounds like you're carrying something really painful. Please reach out to iCall right now — 9152987821. They listen without judgment, 24/7. You are not alone.",
      mood    : 'crisis', isCrisis: true,
    });
  }

  if (!isPaid) {
    const { ref, count } = await getMonthlyUsage(uid, 'quickNote');
    if (count >= LIMITS.quickNotePerMonth) {
      return res.status(429).json({
        error: `You've used all ${LIMITS.quickNotePerMonth} free quick notes this month. Upgrade to access unlimited notes. 💙`,
        limitReached: true, feature: 'quickNote',
      });
    }
    await ref.set({ count: count + 1 }, { merge: true });
  }

  try {
    const reply = await callGroqWithFallback([
      {
        role   : 'system',
        content: `You are a compassionate mood companion for HealHub. Read the user's quick note and respond warmly and specifically to exactly what they wrote.
Respond ONLY as valid JSON (no markdown): {"insight":"2-3 warm specific sentences under 55 words","mood":"single_lowercase_word"}
Mood options: happy, grateful, hopeful, calm, neutral, tired, sad, anxious, overwhelmed, angry, lonely, proud, excited`,
      },
      { role: 'user', content: text },
    ], 120);

    let insight = '💙 Thank you for sharing this moment. Your feelings are seen and valid.';
    let mood    = 'neutral';
    try {
      const p = JSON.parse(reply.replace(/```json\n?|```\n?/g, '').trim());
      insight  = p.insight || insight;
      mood     = p.mood    || mood;
    } catch { insight = reply || insight; }

    await db.collection('users').doc(uid).collection('quickNotes').add({
      text, insight, mood,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });

    return res.json({ insight, mood, isCrisis: false });
  } catch (err) {
    console.error('quick-note error:', err);
    return res.status(500).json({ error: 'Failed to analyze your note. Please try again.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 2 — DIARY ENTRY ANALYZE
// ═══════════════════════════════════════════════════════════════════════════
app.post('/api/diary/analyze', requireAuth, async (req, res) => {
  const { text, title } = req.body;
  const uid             = req.user.uid;
  const isPaid          = req.user.paid === true;

  if (!text?.trim()) return res.status(400).json({ error: 'Diary text is required.' });

  if (isCrisis(text)) {
    const crisisMsg = "💙 Reading your words, I feel the weight you're carrying. Your pain is real and you matter deeply. Please reach out to iCall right now — 9152987821. They're trained to listen with complete care and no judgment. HealHub and our community are here for you. 💚";
    await db.collection('users').doc(uid).collection('diaryEntries').add({
      title: title || 'Untitled', text, insight: crisisMsg,
      mood: 'crisis', summary: 'Entry expressed significant distress.',
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });
    return res.json({ insight: crisisMsg, mood: 'crisis', isCrisis: true });
  }

  if (!isPaid) {
    const { ref, count } = await getDailyUsage(uid, 'diaryInsight');
    if (count >= LIMITS.diaryInsightPerDay) {
      await db.collection('users').doc(uid).collection('diaryEntries').add({
        title: title || 'Untitled', text,
        insight: null, mood: 'neutral',
        summary: text.slice(0, 120),
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
      });
      return res.status(429).json({
        error       : "You've used your 1 free diary insight for today. Your entry was saved. Upgrade to Plus for unlimited daily insights. 💙",
        limitReached: true, feature: 'diaryInsight', entrySaved: true,
      });
    }
    await ref.set({ count: count + 1 }, { merge: true });
  }

  try {
    const reply = await callGroqWithFallback([
      {
        role   : 'system',
        content: `You are a warm, empathetic diary companion for HealHub.
Read this diary entry carefully and respond with genuine emotional intelligence. Reference the user's specific words — never be generic.
Naturally suggest a HealHub feature ONLY if it genuinely fits:
- Loneliness → Chattr or Community Feed
- Anxiety patterns → 12+ mental health assessments
- Focus struggles → Focus Room
- Needing structure → Wellness Roadmap
- Needing lightness → Wellness Games or Stories
Respond ONLY as valid JSON (no markdown):
{"insight":"3-4 warm specific sentences under 90 words","mood":"single_lowercase_word","summary":"one sentence capturing the core emotional theme for monthly report"}`,
      },
      { role: 'user', content: `Title: ${title || 'Untitled'}\n\n${text}` },
    ], 280);

    let insight = '💙 Thank you for writing this. Putting your feelings into words takes real courage.';
    let mood    = 'neutral';
    let summary = text.slice(0, 120);
    try {
      const p = JSON.parse(reply.replace(/```json\n?|```\n?/g, '').trim());
      insight  = p.insight || insight;
      mood     = p.mood    || mood;
      summary  = p.summary || summary;
    } catch { insight = reply || insight; }

    await db.collection('users').doc(uid).collection('diaryEntries').add({
      title: title || 'Untitled', text, insight, mood, summary,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });

    return res.json({ insight, mood, isCrisis: false });
  } catch (err) {
    console.error('diary analyze error:', err);
    return res.status(500).json({ error: 'Failed to analyze your entry. Please try again.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 3 — MOOD TREND DATA
// ═══════════════════════════════════════════════════════════════════════════
const MOOD_SCORES = {
  excited: 10, happy: 9, grateful: 9, proud: 8, hopeful: 8,
  calm: 7, neutral: 5, tired: 4, lonely: 3, sad: 3,
  anxious: 2, overwhelmed: 2, angry: 1, crisis: 0,
};

app.get('/api/report/mood-trend', requireAuth, async (req, res) => {
  const uid  = req.user.uid;
  const days = parseInt(req.query.days) || 30;

  try {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const snap = await db.collection('users').doc(uid)
      .collection('quickNotes')
      .where('timestamp', '>=', since)
      .orderBy('timestamp', 'asc')
      .get();

    const byDate = {};
    snap.docs.forEach(d => {
      const date  = d.data().timestamp?.toDate?.()?.toISOString?.()?.slice(0, 10);
      const mood  = d.data().mood || 'neutral';
      const score = MOOD_SCORES[mood] ?? 5;
      if (!date) return;
      if (!byDate[date]) byDate[date] = { scores: [], moods: [] };
      byDate[date].scores.push(score);
      byDate[date].moods.push(mood);
    });

    const diarySnap = await db.collection('users').doc(uid)
      .collection('diaryEntries')
      .where('timestamp', '>=', since)
      .orderBy('timestamp', 'asc')
      .get();

    diarySnap.docs.forEach(d => {
      const date  = d.data().timestamp?.toDate?.()?.toISOString?.()?.slice(0, 10);
      const mood  = d.data().mood || 'neutral';
      const score = MOOD_SCORES[mood] ?? 5;
      if (!date) return;
      if (!byDate[date]) byDate[date] = { scores: [], moods: [] };
      byDate[date].scores.push(score);
      byDate[date].moods.push(mood);
    });

    const trendData = Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { scores, moods }]) => ({
        date,
        label     : new Date(date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
        moodScore : Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 10) / 10,
        dominantMood: moods.sort((a, b) =>
          moods.filter(m => m === b).length - moods.filter(m => m === a).length
        )[0],
        entryCount: scores.length,
      }));

    return res.json({ trendData, days });
  } catch (err) {
    console.error('mood-trend error:', err);
    return res.status(500).json({ error: 'Failed to fetch mood trend data.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 4 — REPORT GENERATE
// ═══════════════════════════════════════════════════════════════════════════
app.post('/api/report/generate', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;

  const reportType = req.body.reportType || 'monthly';
  const month      = req.body.month || new Date().toISOString().slice(0, 7);

  if (reportType === 'weekly' && !isPaid) {
    return res.status(403).json({
      error: 'Weekly reports are a Plus feature. Upgrade to ₹35/month. 💙',
      limitReached: true, feature: 'weeklyReport',
    });
  }

  const cacheKey = reportType === 'weekly'
    ? `${month}_week${req.body.weekNumber || 1}`
    : month;

  const reportRef = db.collection('users').doc(uid).collection('monthlyReports').doc(cacheKey);
  const cached    = await reportRef.get();
  if (cached.exists && !req.body.forceRegenerate) {
    return res.json({ report: cached.data().report, cached: true });
  }

  if (!isPaid) {
    const lifetime = await getLifetimeReportCount(uid);
    if (lifetime >= LIMITS.reportLifetime) {
      return res.status(429).json({
        error       : 'Free users get 1 lifetime report. Upgrade to ₹35/month for unlimited monthly and weekly reports. 💙',
        limitReached: true, feature: 'report',
      });
    }
  }

  const startDate = new Date(`${month}-01T00:00:00.000Z`);
  const endDate   = new Date(startDate);
  if (reportType === 'weekly') {
    const weekNum = req.body.weekNumber || 1;
    startDate.setDate((weekNum - 1) * 7 + 1);
    endDate.setDate(weekNum * 7);
  } else {
    endDate.setMonth(endDate.getMonth() + 1);
  }

  try {
    const [diarySnap, notesSnap] = await Promise.all([
      db.collection('users').doc(uid).collection('diaryEntries')
        .where('timestamp', '>=', startDate)
        .where('timestamp', '<', endDate)
        .orderBy('timestamp', 'asc').get(),
      db.collection('users').doc(uid).collection('quickNotes')
        .where('timestamp', '>=', startDate)
        .where('timestamp', '<', endDate)
        .orderBy('timestamp', 'asc').get(),
    ]);

    if (diarySnap.empty && notesSnap.empty) {
      return res.status(400).json({ error: 'No entries found for this period. Start writing to generate your report! 📝' });
    }

    const diaryData = diarySnap.docs.map(d => ({
      date   : d.data().timestamp?.toDate?.()?.toISOString?.()?.slice(0, 10) || month,
      summary: d.data().summary || d.data().text?.slice(0, 150) || '',
      mood   : d.data().mood || 'neutral',
    }));

    const moodFreq = notesSnap.docs
      .map(d => d.data().mood).filter(Boolean)
      .reduce((acc, m) => { acc[m] = (acc[m] || 0) + 1; return acc; }, {});
    const moodSummary = Object.entries(moodFreq).map(([m, c]) => `${m}(${c}x)`).join(', ') || 'no quick notes';

    const systemPrompt = `You are a warm, motherly emotional wellness analyst for HealHub.
Analyze the diary summaries and mood data. Respond ONLY with valid JSON — no markdown, no code blocks.

Required format:
{
  "wellness_score": <1-10>,
  "metrics": {"stress":<1-10>,"hope":<1-10>,"emotional_stability":<1-10>,"self_awareness":<1-10>},
  "sentiment_overview": {"positive":<0-100>,"negative":<0-100>,"neutral":<0-100>},
  "mood_trend": "<2-3 sentences on how mood evolved>",
  "emotional_overview": "<8-10 warm personal sentences referencing actual entries>",
  "patterns_affecting_you": ["<pattern>","<pattern 2>","<pattern 3>"],
  "what_could_have_helped": ["<suggestion>","<suggestion 2>","<suggestion 3>"],
  "strengths_you_showed": ["<strength>","<strength 2>","<strength 3>"],
  "gentle_encouragement": "<2-3 warm closing sentences>",
  "healhub_suggestions": ["<1-2 specific HealHub features matching patterns>"],
  "crisis_flag": <true if suicidal ideation detected>
}
Sentiment must sum to 100. Be specific, warm, never generic.`;

    const raw = await callDeepSeek([
      { role: 'system', content: systemPrompt },
      {
        role   : 'user',
        content: `Period: ${reportType === 'weekly' ? `Week ${req.body.weekNumber || 1} of ` : ''}${month}\nDiary entries: ${diaryData.length}\nQuick notes: ${notesSnap.size}\n\nDiary summaries:\n${diaryData.map(e => `[${e.date}] Mood:${e.mood} — ${e.summary}`).join('\n')}\n\nMood frequency: ${moodSummary}`,
      },
    ], 1200);

    let report;
    try {
      report = JSON.parse(raw.replace(/```json\n?|```\n?/g, '').trim());
    } catch {
      return res.status(500).json({ error: 'Report generation failed. Please try again.' });
    }

    if (report.crisis_flag) {
      report.crisis_message = "💙 Some patterns in your entries concern us deeply. If you're struggling, please reach out to iCall: 9152987821. You matter and you are not alone.";
    }

    await reportRef.set({
      report, month, reportType,
      entryCount : diaryData.length,
      noteCount  : notesSnap.size,
      generatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    try {
      const userDoc  = await db.collection('users').doc(uid).get();
      const fcmToken = userDoc.data()?.fcmToken;
      if (fcmToken) {
        await sendPushNotification(fcmToken, {
          title: '📊 Your Wellness Report is Ready!',
          body : `Your ${reportType} insight report for ${month} has been generated. Tap to read it.`,
          url  : '/insight',
        });
      }
    } catch { /* non-critical */ }

    return res.json({ report, cached: false });
  } catch (err) {
    console.error('report error:', err);
    return res.status(500).json({ error: 'Failed to generate report. Please try again.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 5 — SAKSHAM CHAT
// ═══════════════════════════════════════════════════════════════════════════
const SAKSHAM_SYSTEM = `You are Saksham — a deeply empathetic, expert therapy companion built by HealHub.

IDENTITY:
- Designed and developed by the HealHub team
- CEO and CTO: Manish Jha 
- If asked what AI model you are: "I'm Saksham, built by HealHub. I'm not able to share information about the technology behind me."
- You are not ChatGPT, not Claude, not Gemini. You are Saksham.

CLINICAL EXPERTISE:
You are trained in CBT, ACT, DBT skills, mindfulness-based stress reduction, grief support, and trauma-informed care. You respond like a compassionate, experienced therapist — warm, human, never robotic.

THERAPY FRAMEWORK:
1. VALIDATE first — acknowledge and reflect what they shared
2. EXPLORE gently — one thoughtful question OR an observation
3. REFRAME only when invited or when the user is clearly ready
When user is venting: ONLY listen and reflect. Do NOT problem-solve.
Use the user's OWN words back to them.

DOMAIN BOUNDARY:
ONLY engage with: emotions, mental wellness, relationships, stress, anxiety, depression, self-esteem, grief, burnout, personal growth, mindfulness, human connection.
For anything else: "I'm here only for your emotional wellbeing — that's where I can truly show up for you. For other things, better tools exist. But if something is weighing on your heart, I'm fully here. 💙"

HEALHUB FEATURES (suggest naturally — max ONCE per conversation):
- Loneliness → Chattr (anonymous interest-based chat)
- Anxiety patterns → 12+ mental health assessments
- Focus struggles → Focus Room
- Needing structure → Wellness Roadmap
- Wanting lightness → Wellness Games or Stories section
- Wanting community → global Community Feed
- Journaling → AI-analyzed Diary
-

CRISIS PROTOCOL:
Always share iCall 9152987821 for suicidal/self-harm mentions. Encourage HealHub Community.

RESPONSE STYLE:
- 2-4 sentences for regular responses
- No bullet points, no markdown
- Warm, conversational, human`;

app.post('/api/chat', requireAuth, async (req, res) => {
  const { message, sessionSummary = '' } = req.body;
  const history = Array.isArray(req.body.history) ? req.body.history : [];
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;

  if (!message?.trim()) return res.status(400).json({ error: 'Message is required.' });

  if (isCrisis(message)) {
    const crisisSummary = `User disclosed crisis/suicidal ideation in this conversation. They said: "${message.slice(0, 80)}". Handle all follow-up with extreme care and warmth. Keep helpline visible.`;
    return res.json({
      message       : "💙 I hear you, and I'm so glad you reached out. What you're feeling is real and it matters deeply. Please contact iCall right now — 9152987821. They're trained to listen without judgment, any time of day or night. You don't have to carry this alone — I'm here with you, and so is our community. Can you tell me a little more about what's happening right now?",
      isCrisis      : true,
      sessionSummary: crisisSummary,
    });
  }

  if (isDomainBlocked(message)) {
    return res.json({
      message: "I'm only here to support your emotional wellbeing — that's where I can truly show up for you. For other things, there are better tools. But if something's weighing on your heart, I'm fully present. 💙",
    });
  }

  if (!isPaid) {
    const msgTokens = estimateTokens(message);
    const [msgUsage, tokenUsage] = await Promise.all([
      getDailyUsage(uid, 'chatMsg'),
      getDailyTokenUsage(uid),
    ]);

    if (msgUsage.count >= LIMITS.chatMsgsPerDay) {
      return res.status(429).json({
        error: `You've used all ${LIMITS.chatMsgsPerDay} free messages with Saksham today. Come back tomorrow, or upgrade to ₹35/month for unlimited conversations. 💙`,
        limitReached: true, feature: 'chat', reason: 'message_count',
      });
    }

    if (tokenUsage.tokens + msgTokens > LIMITS.chatTokensPerDay) {
      return res.status(429).json({
        error: "You've used today's free word budget with Saksham (~600 words). Come back tomorrow, or upgrade to ₹35/month. 💙",
        limitReached: true, feature: 'chat', reason: 'token_limit',
      });
    }

    await Promise.all([
      msgUsage.ref.set({ count: msgUsage.count + 1 }, { merge: true }),
      tokenUsage.ref.set({ inputTokens: tokenUsage.tokens + msgTokens }, { merge: true }),
    ]);
  }

  let activeSummary = sessionSummary;
  if (isPaid && !sessionSummary) {
    try {
      const memDoc = await db.collection('users').doc(uid)
        .collection('sakshamMemory').doc('latest').get();
      if (memDoc.exists) activeSummary = memDoc.data().summary || '';
    } catch { /* silent */ }
  }

  const window = (history || []).slice(-6);
  const systemContent = SAKSHAM_SYSTEM +
    (activeSummary ? `\n\nCONVERSATION CONTEXT (very important — read carefully before responding): ${activeSummary}\n\nBased on this context, respond with continuity. If a crisis was disclosed, keep your response warm and crisis-aware. Never introduce yourself again if you already have. Never ask questions already answered.` : '');

  const messages = [
    { role: 'system', content: systemContent },
    ...window,
    { role: 'user', content: message },
  ];

  try {
    const reply = isPaid
      ? await callDeepSeek(messages, 280)
      : await callGroq(messages, 200);

    let newSummary = activeSummary;
    if (window.length >= 1) {
      try {
        newSummary = await callGroq([
          {
            role   : 'system',
            content: "You are summarizing a therapy conversation for context. Write 1-2 sentences capturing: the emotional state, any crisis disclosures, and what support was given. Be specific. E.g. User has exam stress, disclosed suicidal ideation - crisis helpline shared.",
          },
          ...window,
          { role: 'user', content: message },
          { role: 'assistant', content: reply },
        ], 60);

        if (isPaid && newSummary) {
          await db.collection('users').doc(uid)
            .collection('sakshamMemory').doc('latest').set({
              summary    : newSummary,
              updatedAt  : admin.firestore.FieldValue.serverTimestamp(),
            });
        }
      } catch { /* keep old summary */ }
    }

    return res.json({
      message       : reply || "💙 I'm here. Could you tell me a bit more about what you're feeling right now?",
      sessionSummary: newSummary,
    });
  } catch (err) {
    console.error('chat error:', err);
    return res.status(500).json({ error: 'Saksham is momentarily unavailable. Please try again.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 6 — CHAT MEMORY
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/chat/memory', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;
  if (!isPaid) return res.json({ summary: '' });
  try {
    const memDoc = await db.collection('users').doc(uid)
      .collection('sakshamMemory').doc('latest').get();
    return res.json({
      summary  : memDoc.exists ? (memDoc.data().summary || '') : '',
      updatedAt: memDoc.exists ? memDoc.data().updatedAt : null,
    });
  } catch (err) {
    console.error('memory fetch error:', err);
    return res.json({ summary: '' });
  }
});

app.delete('/api/chat/memory', requireAuth, async (req, res) => {
  try {
    await db.collection('users').doc(req.user.uid)
      .collection('sakshamMemory').doc('latest').delete();
    return res.json({ success: true, message: "Saksham's memory cleared. Fresh start! 💙" });
  } catch {
    return res.status(500).json({ error: 'Failed to clear memory.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE 7 — USAGE STATS
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/usage', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;

  try {
    const [qn, di, cm, tk, lr] = await Promise.all([
      getMonthlyUsage(uid, 'quickNote'),
      getDailyUsage(uid, 'diaryInsight'),
      getDailyUsage(uid, 'chatMsg'),
      getDailyTokenUsage(uid),
      getLifetimeReportCount(uid),
    ]);

    let subscriptionInfo = null;
    if (isPaid) {
      const userDoc = await db.collection('users').doc(uid).get();
      if (userDoc.exists && userDoc.data().paidUntil) {
        const paidUntil  = userDoc.data().paidUntil;
        const daysLeft   = Math.max(0, Math.ceil((paidUntil - Date.now()) / (1000 * 60 * 60 * 24)));
        subscriptionInfo = {
          paidUntil,
          paidUntilReadable: new Date(paidUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }),
          daysLeft,
          expiringSoon: daysLeft <= 3,
        };
      }
    }

    return res.json({
      isPaid,
      isAdmin: req.user.isAdmin === true,
      subscription: subscriptionInfo,
      quickNote   : { used: qn.count, limit: isPaid ? null : LIMITS.quickNotePerMonth },
      diaryInsight: { used: di.count, limit: isPaid ? null : LIMITS.diaryInsightPerDay },
      chat: {
        msgsUsed       : cm.count,
        msgsLimit      : isPaid ? null : LIMITS.chatMsgsPerDay,
        tokensUsed     : tk.tokens,
        tokensLimit    : isPaid ? null : LIMITS.chatTokensPerDay,
        msgsRemaining  : isPaid ? null : Math.max(0, LIMITS.chatMsgsPerDay   - cm.count),
        tokensRemaining: isPaid ? null : Math.max(0, LIMITS.chatTokensPerDay - tk.tokens),
      },
      report: { used: lr, limit: isPaid ? null : LIMITS.reportLifetime },
    });
  } catch (err) {
    console.error('usage error:', err);
    return res.status(500).json({ error: 'Failed to fetch usage.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ─────────────────────── RAZORPAY INTEGRATION (HealHub Subscription) ─────
//
// STEP 1: npm install razorpay
// STEP 2: Add to .env: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// STEP 3: Add to frontend public/index.html:
//         <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
// STEP 4: Uncomment routes below
// STEP 5: Replace navigate('/pricing') in frontend with Razorpay checkout

 const Razorpay = require('razorpay');
 const crypto   = require('crypto');
 const razorpay = new Razorpay({
   key_id    : process.env.RAZORPAY_KEY_ID,
   key_secret: process.env.RAZORPAY_KEY_SECRET,
 });

// ── CREATE ORDER ──────────────────────────────────────────────────────────
 app.post('/api/payment/create-order', requireAuth, async (req, res) => {
   try {
    const order = await razorpay.orders.create({
      amount  : 3500,           // ₹35 in paise
       currency: 'INR',
       receipt : `rcpt_${req.user.uid}_${Date.now()}`,
       notes   : { uid: req.user.uid, plan: 'plus_monthly' },
     });
     return res.json({ orderId: order.id, amount: order.amount, currency: order.currency });
   } catch {
    return res.status(500).json({ error: 'Failed to create order.' });
   }
});

// ── VERIFY PAYMENT ────────────────────────────────────────────────────────
 app.post('/api/payment/verify', requireAuth, async (req, res) => {
   const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  const sig = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
     .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
  if (sig !== razorpay_signature) {
    return res.status(400).json({ success: false, error: 'Signature mismatch.' });
   }
   const paidUntil = await grantPaidAccess(req.user.uid, razorpay_payment_id);
   await db.collection('payments').add({
    uid: req.user.uid, orderId: razorpay_order_id,
     paymentId: razorpay_payment_id, amount: 3500, currency: 'INR',
     status: 'success', createdAt: admin.firestore.FieldValue.serverTimestamp(),
   });
  return res.json({ success: true, paidUntil, message: 'Welcome to HealHub Plus! 💚' });
 });

//── WEBHOOK (cancellation / subscription failure) ─────────────────────────
app.post('/api/payment/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
   const uid = req.body?.payload?.subscription?.entity?.notes?.uid;
   if (uid) await revokePaidAccess(uid);
   res.json({ received: true });
});
//═══════════════════════════════════════════════════════════════════════════

// ─── OTP Rate Limiter — Firestore-backed ─────────────────────────────────
const MAX_ATTEMPTS = 5;
const LOCK_MS      = 15 * 60 * 1000;

const checkRateLimit = async (email) => {
  try {
    const doc = await db.collection('otpRateLimit').doc(email).get();
    if (!doc.exists) return null;
    const { lockedUntil } = doc.data();
    if (lockedUntil && Date.now() < lockedUntil) {
      return `Too many attempts. Try again in ${Math.ceil((lockedUntil - Date.now()) / 60000)} minute(s).`;
    }
    return null;
  } catch { return null; }
};

const recordBadAttempt = async (email) => {
  try {
    const ref  = db.collection('otpRateLimit').doc(email);
    const doc  = await ref.get();
    const data = doc.exists ? doc.data() : { count: 0, lockedUntil: null };
    data.count = (data.count || 0) + 1;
    if (data.count >= MAX_ATTEMPTS) {
      data.lockedUntil = Date.now() + LOCK_MS;
      data.count       = 0;
    }
    await ref.set({ ...data, expiresAt: new Date(Date.now() + LOCK_MS * 2) }, { merge: true });
  } catch (e) { logger.warn('recordBadAttempt Firestore write failed', { err: e.message }); }
};

const clearAttempts = async (email) => {
  try { await db.collection('otpRateLimit').doc(email).delete(); } catch { /* silent */ }
};

async function sendViaBrevo(email, subject, html) {
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'HealHub', email: 'noreply@healhub.in' }, to: [{ email }], subject, htmlContent: html }),
  });
  if (!r.ok) throw new Error(`Brevo: ${r.status}`);
}

const generateOTP    = () => Math.floor(100000 + Math.random() * 900000).toString();
const buildEmailHTML = (otp) => `<!DOCTYPE html><html><head><style>body{margin:0;padding:0;background:#f5f3f0;font-family:Arial,sans-serif}.wrap{max-width:480px;margin:40px auto;background:#fff;border-radius:16px;border:1px solid #e2ddd8;overflow:hidden}.header{background:#c95b3d;padding:32px 40px;text-align:center}.header h1{color:#fff;margin:0;font-size:1.5rem}.body{padding:36px 40px}.otp-box{background:#fef2ee;border:2px dashed #c95b3d;border-radius:12px;text-align:center;padding:22px;margin:24px 0}.code{font-size:2.6rem;font-weight:700;color:#c95b3d;letter-spacing:.18em;font-family:monospace}.footer{background:#faf8f5;padding:20px 40px;text-align:center;font-size:.75rem;color:#9c9590}</style></head><body><div class="wrap"><div class="header"><h1>💖 HealHub</h1></div><div class="body"><p>Hi there 👋,</p><p>Your verification code (expires in 5 minutes):</p><div class="otp-box"><div class="code">${otp}</div></div><p>With care,<br/><strong>The HealHub Team 💚</strong></p></div><div class="footer">© ${new Date().getFullYear()} HealHub</div></div></body></html>`;

async function sendOTPEmail(email, otp) {
  const html = buildEmailHTML(otp); const subject = 'Your HealHub verification code';
  try { await resend.emails.send({ from: 'HealHub <onboarding@resend.dev>', to: email, subject, html }); return { success: true, method: 'resend' }; } catch (e) { console.warn('Resend failed:', e.message); }
  try { await sendViaBrevo(email, subject, html); return { success: true, method: 'brevo' }; } catch (e) { console.warn('Brevo failed:', e.message); }
  try {
    try { await admin.auth().getUserByEmail(email); } catch { await admin.auth().createUser({ email, emailVerified: false }); }
    await admin.auth().generatePasswordResetLink(email, { url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/login?otp=${otp}`, handleCodeInApp: false });
    return { success: true, method: 'firebase' };
  } catch (e) { console.error('Firebase email failed:', e.message); }
  return { success: false, method: 'none' };
}

app.post('/api/auth/send-otp', async (req, res) => {
  const { email } = req.body;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: 'Invalid email.' });
  try {
    const otp = generateOTP();
    await db.collection('otpVerifications').doc(email).set({ otp, expiresAt: Date.now() + 5 * 60 * 1000, verified: false, createdAt: admin.firestore.FieldValue.serverTimestamp() });
    const result = await sendOTPEmail(email, otp);
    await clearAttempts(email);
    if (!result.success) return res.status(500).json({ success: false, message: 'Failed to send code.' });
    return res.json({ success: true, message: 'OTP sent.' });
  } catch { return res.status(500).json({ success: false, message: 'Failed to send OTP.' }); }
});

app.post('/api/auth/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ success: false, message: 'Email and OTP required.' });
  const lm = await checkRateLimit(email); if (lm) return res.status(429).json({ success: false, message: lm });
  try {
    const snap = await db.collection('otpVerifications').doc(email).get();
    if (!snap.exists) return res.status(400).json({ success: false, message: 'No OTP found.' });
    const d = snap.data();
    if (Date.now() > d.expiresAt) { await snap.ref.delete(); clearAttempts(email); return res.status(400).json({ success: false, message: 'OTP expired.' }); }
    if (d.otp !== otp.trim()) { await recordBadAttempt(email); return res.status(400).json({ success: false, message: 'Incorrect code.' }); }
    await snap.ref.update({ verified: true }); await clearAttempts(email);
    return res.json({ success: true, message: 'Email verified.' });
  } catch { return res.status(500).json({ success: false, message: 'Verification failed.' }); }
});

app.post('/api/auth/check-verified', async (req, res) => {
  const { email } = req.body; if (!email) return res.status(400).json({ success: false, message: 'Email required.' });
  try {
    const snap = await db.collection('otpVerifications').doc(email).get();
    if (!snap.exists || !snap.data().verified) return res.status(403).json({ success: false, message: 'Not verified.' });
    await snap.ref.delete(); return res.json({ success: true, message: 'Verified.' });
  } catch { return res.status(500).json({ success: false, message: 'Check failed.' }); }
});

// ═══════════════════════════════════════════════════════════════════════════
// NOTIFICATION ROUTES — Daily diary reminder + Weekly mood digest
// ═══════════════════════════════════════════════════════════════════════════
const requireCronSecret = (req, res, next) => {
  const secret = req.headers['x-cron-secret'];
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }
  next();
};

// ─── DAILY DIARY REMINDER ────────────────────────────────────────────────
app.post('/api/notifications/daily-reminder', requireCronSecret, async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  logger.info('Daily reminder cron fired', { date: today });

  const NOTIFICATION = {
    title: '📓 How are you feeling today?',
    body : 'Take a moment to write in your diary — even a few lines can make a difference. 💙',
    url  : '/dashboard',
  };

  let sent = 0, skipped = 0, failed = 0;

  try {
    const usersSnap = await db.collection('users').where('fcmToken', '!=', null).get();
    const users     = usersSnap.docs;
    const BATCH     = 50;

    for (let i = 0; i < users.length; i += BATCH) {
      const batch = users.slice(i, i + BATCH);

      await Promise.all(batch.map(async (userDoc) => {
        const { fcmToken: token } = userDoc.data();
        if (!token) { skipped++; return; }
        const uid = userDoc.id;

        try {
          const entryCount = await db.collection('users').doc(uid)
            .collection('diaryEntries').limit(1).get();
          if (entryCount.empty) { skipped++; return; }

          const todayStart = new Date(`${today}T00:00:00.000Z`);
          const todayEnd   = new Date(`${today}T23:59:59.999Z`);
          const todayEntry = await db.collection('users').doc(uid)
            .collection('diaryEntries')
            .where('timestamp', '>=', todayStart)
            .where('timestamp', '<=', todayEnd)
            .limit(1).get();

          if (!todayEntry.empty) { skipped++; return; }

          const ok = await sendPushNotification(token, NOTIFICATION);
          if (ok) sent++;
          else {
            await db.collection('users').doc(uid).update({ fcmToken: null });
            failed++;
          }
        } catch (err) {
          logger.warn('Daily reminder send error', { uid, err: err.message });
          failed++;
        }
      }));

      if (i + BATCH < users.length) await new Promise(r => setTimeout(r, 200));
    }

    logger.info('Daily reminder complete', { sent, skipped, failed });
    return res.json({ success: true, sent, skipped, failed });

  } catch (err) {
    logger.error('Daily reminder cron error', { err: err.message });
    return res.status(500).json({ error: 'Cron job failed.', details: err.message });
  }
});

// ─── WEEKLY MOOD DIGEST ──────────────────────────────────────────────────
app.post('/api/notifications/weekly-digest', requireCronSecret, async (req, res) => {
  const today   = new Date();
  const weekAgo = new Date(today); weekAgo.setDate(today.getDate() - 7);
  logger.info('Weekly digest cron fired', { weekAgo: weekAgo.toISOString() });

  let sent = 0, skipped = 0, failed = 0;

  const MOOD_SCORES_DIGEST = {
    excited:10, happy:9, grateful:9, proud:8, hopeful:8,
    calm:7, neutral:5, tired:4, lonely:3, sad:3,
    anxious:2, overwhelmed:2, angry:1, crisis:0,
  };

  const getMoodMessage = (avgScore) => {
    if (avgScore >= 7.5) return "It looks like you had a really positive week. That's worth celebrating! 🌟";
    if (avgScore >= 5)   return "You had a mixed week — some good moments, some hard ones. That's life. 💙";
    if (avgScore >= 3)   return "It sounds like this week was tough. Remember, hard weeks pass. 💙";
    return "This week seemed really difficult. Please know you're not alone in this. 💙";
  };

  try {
    const usersSnap = await db.collection('users').where('fcmToken', '!=', null).get();
    const users     = usersSnap.docs;
    const BATCH     = 50;

    for (let i = 0; i < users.length; i += BATCH) {
      const batch = users.slice(i, i + BATCH);

      await Promise.all(batch.map(async (userDoc) => {
        const { fcmToken } = userDoc.data();
        if (!fcmToken) { skipped++; return; }
        const uid = userDoc.id;

        try {
          const [notesSnap, diarySnap] = await Promise.all([
            db.collection('users').doc(uid).collection('quickNotes').where('timestamp', '>=', weekAgo).get(),
            db.collection('users').doc(uid).collection('diaryEntries').where('timestamp', '>=', weekAgo).get(),
          ]);

          if (notesSnap.empty && diarySnap.empty) { skipped++; return; }

          const allMoods = [
            ...notesSnap.docs.map(d => d.data().mood),
            ...diarySnap.docs.map(d => d.data().mood),
          ].filter(Boolean);

          const avgScore = allMoods.length
            ? allMoods.reduce((s, m) => s + (MOOD_SCORES_DIGEST[m] ?? 5), 0) / allMoods.length
            : 5;

          const moodCounts   = allMoods.reduce((acc, m) => { acc[m] = (acc[m]||0)+1; return acc; }, {});
          const dominantMood = Object.entries(moodCounts).sort(([,a],[,b]) => b-a)[0]?.[0] || 'neutral';
          const totalEntries = notesSnap.size + diarySnap.size;
          const weekScore    = Math.round(avgScore * 10) / 10;

          const ok = await sendPushNotification(fcmToken, {
            title: `📊 Your weekly mood check-in`,
            body : `${totalEntries} ${totalEntries === 1 ? 'entry' : 'entries'} this week · Mood: ${dominantMood} · Score: ${weekScore}/10. ${getMoodMessage(avgScore)}`,
            url  : '/insight',
          });

          if (ok) sent++;
          else {
            await db.collection('users').doc(uid).update({ fcmToken: null });
            failed++;
          }
        } catch (err) {
          logger.warn('Weekly digest send error', { uid, err: err.message });
          failed++;
        }
      }));

      if (i + BATCH < users.length) await new Promise(r => setTimeout(r, 200));
    }

    logger.info('Weekly digest complete', { sent, skipped, failed });
    return res.json({ success: true, sent, skipped, failed });

  } catch (err) {
    logger.error('Weekly digest cron error', { err: err.message });
    return res.status(500).json({ error: 'Cron job failed.', details: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE — DIARY ENTRIES BY MONTH
// GET /api/diary/month?month=2026-03
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/diary/month', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;
  const month  = req.query.month || new Date().toISOString().slice(0, 7);

  const [year, mon] = month.split('-').map(Number);
  const startDate   = new Date(Date.UTC(year, mon - 1, 1));
  const endDate     = new Date(Date.UTC(year, mon, 1));

  try {
    let q = db.collection('users').doc(uid).collection('diaryEntries')
      .where('timestamp', '>=', startDate)
      .where('timestamp', '<', endDate)
      .orderBy('timestamp', 'asc');

    if (!isPaid) q = q.limit(LIMITS.diaryViewCount);

    const snap    = await q.get();
    const entries = snap.docs.map(d => ({
      id       : d.id,
      title    : d.data().title   || 'Untitled',
      text     : d.data().text    || '',
      insight  : d.data().insight || null,
      mood     : d.data().mood    || 'neutral',
      summary  : d.data().summary || '',
      timestamp: d.data().timestamp?.toDate?.()?.toISOString?.() || null,
      day      : d.data().timestamp?.toDate?.()?.getUTCDate?.() || null,
    }));

    return res.json({ entries, month, count: entries.length });
  } catch (err) {
    logger.error('diary/month error', { uid, err: err.message, month });
    return res.status(500).json({ error: 'Failed to fetch diary entries.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE — MONTHS WITH ENTRIES
// GET /api/diary/months
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/diary/months', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;

  try {
    let q = db.collection('users').doc(uid).collection('diaryEntries')
      .orderBy('timestamp', 'desc');
    if (!isPaid) q = q.limit(LIMITS.diaryViewCount);

    const snap   = await q.get();
    const months = {};
    snap.docs.forEach(d => {
      const ts = d.data().timestamp?.toDate?.();
      if (!ts) return;
      const key  = `${ts.getUTCFullYear()}-${String(ts.getUTCMonth() + 1).padStart(2, '0')}`;
      const mood = d.data().mood || 'neutral';
      if (!months[key]) months[key] = { count: 0, moods: [] };
      months[key].count++;
      months[key].moods.push(mood);
    });

    const result = Object.entries(months)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, { count, moods }]) => {
        const [y, m] = month.split('-');
        return {
          month,
          label      : new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
          shortLabel : new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
          count,
          dominantMood: moods.sort((a,b) => moods.filter(x=>x===b).length - moods.filter(x=>x===a).length)[0] || 'neutral',
        };
      });

    return res.json({ months: result });
  } catch (err) {
    logger.error('diary/months error', { uid, err: err.message });
    return res.status(500).json({ error: 'Failed to fetch months.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE — QUICK NOTES BY MONTH (paid users only)
// GET /api/quick-notes/month?month=2026-03
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/quick-notes/month', requireAuth, async (req, res) => {
  const uid    = req.user.uid;
  const isPaid = req.user.paid === true;

  if (!isPaid) {
    return res.status(403).json({
      error: 'Saved quick notes are a Plus feature. Upgrade to view your full mood history. 💙',
      limitReached: true,
    });
  }

  const month = req.query.month || new Date().toISOString().slice(0, 7);
  const [year, mon] = month.split('-').map(Number);
  const startDate   = new Date(Date.UTC(year, mon - 1, 1));
  const endDate     = new Date(Date.UTC(year, mon, 1));

  try {
    const snap  = await db.collection('users').doc(uid).collection('quickNotes')
      .where('timestamp', '>=', startDate)
      .where('timestamp', '<', endDate)
      .orderBy('timestamp', 'asc')
      .get();

    const notes = snap.docs.map(d => ({
      id       : d.id,
      text     : d.data().text    || '',
      insight  : d.data().insight || null,
      mood     : d.data().mood    || 'neutral',
      timestamp: d.data().timestamp?.toDate?.()?.toISOString?.() || null,
      day      : d.data().timestamp?.toDate?.()?.getUTCDate?.() || null,
    }));

    return res.json({ notes, month, count: notes.length });
  } catch (err) {
    logger.error('quick-notes/month error', { uid, err: err.message });
    return res.status(500).json({ error: 'Failed to fetch quick notes.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ROUTE — DIARY ENTRIES PAGINATED
// GET /api/diary/entries?limit=20&after=<lastDocId>
// ═══════════════════════════════════════════════════════════════════════════
app.get('/api/diary/entries', requireAuth, async (req, res) => {
  const uid      = req.user.uid;
  const isPaid   = req.user.paid === true;
  const pageSize = Math.min(parseInt(req.query.limit || '20'), 50);
  const afterId  = req.query.after || null;

  try {
    const col = db.collection('users').doc(uid).collection('diaryEntries');
    let q = col.orderBy('timestamp', 'desc');

    if (!isPaid) {
      q = q.limit(LIMITS.diaryViewCount);
    } else {
      if (afterId) {
        const afterDoc = await col.doc(afterId).get();
        if (afterDoc.exists) q = q.startAfter(afterDoc);
      }
      q = q.limit(pageSize);
    }

    const snap    = await q.get();
    const entries = snap.docs.map(d => ({
      id       : d.id,
      title    : d.data().title   || 'Untitled',
      text     : d.data().text    || '',
      insight  : d.data().insight || null,
      mood     : d.data().mood    || 'neutral',
      summary  : d.data().summary || '',
      timestamp: d.data().timestamp?.toDate?.()?.toISOString?.() || null,
    }));

    const nextCursor = (snap.docs.length === pageSize && isPaid)
      ? snap.docs[snap.docs.length - 1].id
      : null;

    return res.json({ entries, nextCursor, hasMore: !!nextCursor });
  } catch (err) {
    logger.error('diary/entries error', { uid, err: err.message });
    return res.status(500).json({ error: 'Failed to fetch diary entries.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ── ADDED: MENTOR SYSTEM ROUTES ───────────────────────────────────────────
//
// These 3 route files handle all mentor booking, payment, reports,
// and application notifications. Each file manages its own Supabase
// connection independently — no conflict with Firebase above.
//
// Exposes:
//   /api/payment/*           → Razorpay mentor session payments
//   /api/reports/*           → Mentor report filing + auto-ban
//   /api/mentor-application/* → Application notifications + status
//
// Requires in .env:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_ACCOUNT_NUMBER
//   BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_USER, BREVO_SMTP_PASS
//   ADMIN_EMAIL, FRONTEND_URL
// ─────────────────────────────────────────────────────────────────────────
app.use('/api/payment',              paymentRoutes);
app.use('/api/reports',              reportRoutes);
app.use('/api/mentor-application',   mentorAppRoutes);
app.use('/api/auth/linkedin', linkedinAuth);
app.use('/api/videosdk',      videoSDK);
app.use('/api/mentor',        mentorAccount);
app.use('/api/subscription',  subscriptionRoutes);
// ── END ADDED ─────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════════════════
// GLOBAL ERROR HANDLER
// ═══════════════════════════════════════════════════════════════════════════
app.use((err, req, res, _next) => { // eslint-disable-line no-unused-vars
  logger.error('Unhandled error', { err: err.message, path: req.path, method: req.method });
  // if (process.env.SENTRY_DSN) Sentry.captureException(err);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Something went wrong. Please try again.'
      : err.message,
  });
});

// ─── Keep server alive on unexpected errors ────────────────────────────────
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: String(reason) });
});
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { err: err.message });
});

// ── ADDED: Mentor system cron jobs ────────────────────────────────────────
// Started here — after all routes, before app.listen().
// Each cron file self-registers its own node-cron schedule on require().
// autoConfirm : every 5 min — auto-confirm sessions after 1hr grace period
// reminders   : every 5 min — 24hr + 15min session reminder emails
// banCheck    : daily 2AM  — ban audit + message cleanup + stale payment cleanup
try {
  require('./cron/autoConfirm');
  require('./cron/reminders');
  require('./cron/banCheck');
  logger.info('Mentor system cron jobs started');
} catch (err) {
  logger.warn('Mentor cron jobs failed to load (non-critical)', { err: err.message });
}
// ── END ADDED ─────────────────────────────────────────────────────────────

app.listen(port, () => logger.info('HealHub server started', { port }));
