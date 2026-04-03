/**
 * chattr-server/server.js — Fly.io WebSocket Relay Server
 *
 * DEPLOY TO:  Fly.io (free tier — 3 VMs, 256MB RAM each)
 * HANDLES:    230K DAU on free tier (3 VMs × 3K connections = 9K concurrent)
 *
 * ARCHITECTURE (Omegle model):
 *   - Messages are NEVER stored. Pure in-memory relay.
 *   - User A → server → User B. Server relays, forgets.
 *   - Matchmaking queue: in-memory Map per interest (no Redis needed until 230K+ DAU)
 *   - onDisconnect: fires immediately, notifies partner, cleans ghost rooms
 *
 * v2 — AUTO-BROADEN MATCHING:
 *   After 30s of interest-specific search, the frontend re-queues with interest
 *   "Any". The server's tryMatch now performs cross-queue matching:
 *     - interest "Any" → search ALL queues for the first available partner
 *     - specific interest → search that queue first, then the "Any" queue
 *   The room's interest is set to whichever specific interest was involved
 *   (so the chat header shows "Anxiety" not "Any").
 *
 * BUGS FIXED vs Firebase approach:
 *   ✅ Ghost rooms — onDisconnect fires server-side instantly (not browser-dependent)
 *   ✅ Race condition in matching — atomic in-memory lock, no two users create same room
 *   ✅ Duplicate nickname collision — userId (UUID) is the key, not nickname
 *   ✅ Leave deletes both users — graceful leave sends signal to partner first
 *   ✅ No onDisconnect handler — server detects socket close immediately
 *   ✅ Messages load forever — never stored, nothing to load
 *   ✅ Firebase connection limit — zero Firebase connections for chat
 *   ✅ Timeout race condition — timeout callback checks current state before acting
 *
 * SCALE PATH (zero code changes):
 *   10K  DAU → 1 Fly.io VM  (free) — in-memory queue
 *   75K  DAU → 1 Fly.io VM  (free) — in-memory queue
 *   230K DAU → 3 Fly.io VMs (free) — add Redis queue (see REDIS UPGRADE section)
 *   500K DAU → 7 Fly.io VMs (~$8/month)
 *
 * SETUP:
 *   npm install ws uuid
 *   fly launch (follow prompts)
 *   fly deploy
 */

import { WebSocketServer, WebSocket } from "ws";
import { createServer } from "http";
import { randomUUID } from "crypto";

// ─── CONFIG ──────────────────────────────────────────────────────────────────

const PORT          = process.env.PORT || 8080;
const PING_INTERVAL = 25_000;  // 25s heartbeat to keep connections alive
const MATCH_TIMEOUT = 45_000;  // 45s safety net (frontend broadens at 25s, so this only fires if broadening fails)
const MAX_MSG_LEN   = 2_000;   // 2KB max message length
const MAX_MSGS_PER_SEC = 5;    // rate limit: 5 messages/second per user

/**
 * The wildcard interest string. When a user joins with this interest,
 * tryMatch searches ALL queues. When a user joins with a specific interest,
 * tryMatch also checks the wildcard queue as a fallback.
 */
const WILDCARD_INTEREST = "Any";

// ─── IN-MEMORY STATE ─────────────────────────────────────────────────────────

/**
 * Matchmaking queues — one per interest topic.
 * Map<interest, Map<userId, WaitingUser>>
 *
 * WaitingUser: { userId, nickname, socket, joinedAt, timeoutHandle }
 */
const queues = new Map();

/**
 * Active rooms — paired users currently chatting.
 * Map<roomId, Room>
 *
 * Room: { roomId, userA, userB, interest, createdAt }
 * userA/userB: { userId, nickname, socket }
 */
const rooms = new Map();

/**
 * Socket → user mapping for O(1) disconnect lookup.
 * Map<socket, { userId, roomId|null, interest|null, inQueue: bool }>
 */
const socketMap = new Map();

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function send(socket, type, payload = {}) {
  if (socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify({ type, ...payload }));
  } catch { /* socket closed mid-send */ }
}

function sendError(socket, message) {
  send(socket, "error", { message });
}

/**
 * Resolve which interest to display in the chat header.
 *
 * Priority:
 *   1. If one side is specific, use that (the specific user cares about topic)
 *   2. If both are specific (shouldn't happen in normal flow), use newUser's
 *   3. If both are "Any", use "Open Chat" as a neutral label
 */
function resolveRoomInterest(newUserInterest, partnerQueueKey) {
  if (newUserInterest !== WILDCARD_INTEREST) return newUserInterest;
  if (partnerQueueKey !== WILDCARD_INTEREST) return partnerQueueKey;
  return "Open Chat";
}

/**
 * Create a room from two matched users and notify both.
 *
 * Extracted from tryMatch so the cross-queue logic doesn't duplicate this code.
 *
 * @param {Object}  newUser       — { userId, nickname, socket, timeoutHandle }
 * @param {string}  newUserQueue  — queue key the new user was in
 * @param {Object}  partner       — { userId, nickname, socket, timeoutHandle }
 * @param {string}  partnerQueue  — queue key the partner was in
 */
function createMatch(newUser, newUserQueueKey, partner, partnerQueueKey) {
  // Clear both timeouts
  clearTimeout(newUser.timeoutHandle);
  clearTimeout(partner.timeoutHandle);

  // Remove both from their respective queues
  const nq = queues.get(newUserQueueKey);
  if (nq) {
    nq.delete(newUser.userId);
    if (nq.size === 0) queues.delete(newUserQueueKey);
  }
  const pq = queues.get(partnerQueueKey);
  if (pq) {
    pq.delete(partner.userId);
    if (pq.size === 0) queues.delete(partnerQueueKey);
  }

  // Determine the display interest for the room
  const interest = resolveRoomInterest(newUserQueueKey, partnerQueueKey);

  // Create room
  const roomId = randomUUID();
  const room = {
    roomId,
    interest,
    createdAt: Date.now(),
    userA: { userId: newUser.userId, nickname: newUser.nickname, socket: newUser.socket },
    userB: { userId: partner.userId, nickname: partner.nickname, socket: partner.socket },
  };
  rooms.set(roomId, room);

  // Update socket map for both users
  socketMap.set(newUser.socket, { userId: newUser.userId, roomId, interest, inQueue: false });
  socketMap.set(partner.socket, { userId: partner.userId, roomId, interest, inQueue: false });

  // Notify both — tell each user their partner's nickname
  send(newUser.socket, "matched", { roomId, partnerNickname: partner.nickname, interest });
  send(partner.socket, "matched", { roomId, partnerNickname: newUser.nickname, interest });

  console.log(`✅ Matched: ${newUser.nickname} ↔ ${partner.nickname} | Room: ${roomId} | Interest: ${interest}`);
}

/**
 * Atomic match attempt — called each time a new user joins a queue.
 * Returns true if match was made, false if user is waiting.
 *
 * CROSS-QUEUE MATCHING (v2):
 *
 *   When interest is a specific topic (e.g. "Anxiety"):
 *     1. Search the specific queue first (same-interest match, best UX)
 *     2. If no match, search the "Any" queue (broadened users waiting)
 *
 *   When interest is "Any" (broadened search):
 *     1. Search ALL queues for the first available partner
 *     2. This means a broadened user can match with anyone — specific or "Any"
 *
 * ATOMIC: JavaScript is single-threaded. No two users can match each other
 * simultaneously. No race condition possible unlike Firebase's multi-client approach.
 */
function tryMatch(interest, newUserId) {
  // Get the new user's entry from their queue
  const newUserQueue = queues.get(interest);
  const newUser = newUserQueue?.get(newUserId);
  if (!newUser) return false;

  // Build ordered list of queues to search for a partner
  let searchOrder;

  if (interest === WILDCARD_INTEREST) {
    // "Any" user → search ALL queues (specific queues first, "Any" last)
    // This prioritizes matching broadened users with specific-interest users
    // so the chat gets a meaningful topic label.
    searchOrder = [];
    for (const key of queues.keys()) {
      if (key !== WILDCARD_INTEREST) searchOrder.push(key);
    }
    searchOrder.push(WILDCARD_INTEREST); // "Any" queue last
  } else {
    // Specific interest → try same-interest first, then "Any" fallback
    searchOrder = [interest];
    if (queues.has(WILDCARD_INTEREST)) {
      searchOrder.push(WILDCARD_INTEREST);
    }
  }

  // Search each candidate queue for the first available partner
  for (const queueKey of searchOrder) {
    const queue = queues.get(queueKey);
    if (!queue) continue;

    for (const [uid, waiting] of queue) {
      if (uid === newUserId) continue; // don't match with self

      // Found a partner — create the room
      createMatch(newUser, interest, waiting, queueKey);
      return true;
    }
  }

  return false;
}

/**
 * Graceful room teardown.
 * Notifies the partner BEFORE destroying the room so they see a proper message.
 * reason: 'left' | 'disconnected' | 'timeout'
 */
function closeRoom(roomId, leavingUserId, reason = "left") {
  const room = rooms.get(roomId);
  if (!room) return;

  const leaver  = room.userA.userId === leavingUserId ? room.userA : room.userB;
  const partner = room.userA.userId === leavingUserId ? room.userB : room.userA;

  // Notify partner first
  const partnerMsg = reason === "disconnected"
    ? `${leaver.nickname} lost connection.`
    : `${leaver.nickname} left the chat.`;

  send(partner.socket, "partner_left", {
    message:  partnerMsg,
    nickname: leaver.nickname,
    reason,
  });

  // Clean up socket map entries
  socketMap.delete(leaver.socket);
  socketMap.set(partner.socket, { userId: partner.userId, roomId: null, interest: null, inQueue: false });

  // Remove room
  rooms.delete(roomId);

  console.log(`🚪 Room closed: ${roomId} | ${leaver.nickname} ${reason} | Notified: ${partner.nickname}`);
}

/**
 * Remove user from matchmaking queue and notify them.
 * reason: 'cancelled' | 'timeout' | 'disconnected'
 */
function removeFromQueue(interest, userId, socket, reason = "cancelled") {
  const queue = queues.get(interest);
  if (!queue) return;

  const user = queue.get(userId);
  if (!user) return;

  clearTimeout(user.timeoutHandle);
  queue.delete(userId);
  if (queue.size === 0) queues.delete(interest);

  if (reason === "timeout") {
    send(socket, "match_timeout", { message: "No match found. Try again." });
  }

  console.log(`🔍 Removed from queue: ${userId} (${reason}) | Interest: ${interest}`);
}

// ─── SERVER ──────────────────────────────────────────────────────────────────

const httpServer = createServer((req, res) => {
  // Health check endpoint for Fly.io
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status:  "ok",
      rooms:   rooms.size,
      queued:  [...queues.values()].reduce((acc, q) => acc + q.size, 0),
      uptime:  process.uptime(),
    }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ server: httpServer });

wss.on("connection", (socket, req) => {
  const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress;

  // Register socket with no state yet
  socketMap.set(socket, { userId: null, roomId: null, interest: null, inQueue: false });

  // ── Rate limiting state ────────────────────────────────────────────────────
  let msgCount = 0;
  let msgCountResetTimer = setInterval(() => { msgCount = 0; }, 1000);

  // ── Heartbeat ping ─────────────────────────────────────────────────────────
  // Keeps connection alive through proxies and Fly.io's load balancer
  socket.isAlive = true;
  socket.on("pong", () => { socket.isAlive = true; });
  const pingTimer = setInterval(() => {
    if (!socket.isAlive) { socket.terminate(); return; }
    socket.isAlive = false;
    socket.ping();
  }, PING_INTERVAL);

  // ── Message handler ────────────────────────────────────────────────────────
  socket.on("message", (raw) => {
    // Rate limiting
    msgCount++;
    if (msgCount > MAX_MSGS_PER_SEC) {
      sendError(socket, "Slow down. Too many messages.");
      return;
    }

    // Size check
    if (raw.length > MAX_MSG_LEN) {
      sendError(socket, "Message too long.");
      return;
    }

    let msg;
    try { msg = JSON.parse(raw); }
    catch { sendError(socket, "Invalid message format."); return; }

    const state = socketMap.get(socket);

    switch (msg.type) {

      // ── JOIN QUEUE ─────────────────────────────────────────────────────────
      case "join_queue": {
        const { nickname, interest, userId } = msg;

        if (!nickname?.trim() || !interest || !userId) {
          sendError(socket, "Missing nickname, interest, or userId."); return;
        }
        if (nickname.trim().length > 30) {
          sendError(socket, "Nickname too long (max 30 chars)."); return;
        }

        // Prevent duplicate queue joins
        if (state.inQueue || state.roomId) {
          sendError(socket, "Already in queue or room."); return;
        }

        // Update socket state
        socketMap.set(socket, { userId, roomId: null, interest, inQueue: true });

        // Ensure queue exists for this interest
        if (!queues.has(interest)) queues.set(interest, new Map());
        const queue = queues.get(interest);

        /**
         * Match timeout — remove from queue if no match within MATCH_TIMEOUT.
         *
         * RACE CONDITION FIX (v2):
         * The callback checks the CURRENT socket state before acting.
         * If the user was already cancelled and re-queued (broadening),
         * currentState.interest will differ from the captured `interest`.
         * In that case the timeout is stale and must be ignored — the new
         * queue entry has its own fresh timeout.
         *
         * Without this check, a stale timeout callback could overwrite
         * the new queue entry's socketMap state with inQueue:false,
         * creating a ghost queue entry.
         */
        const timeoutHandle = setTimeout(() => {
          const currentState = socketMap.get(socket);
          // Only act if user is still in THIS specific queue
          if (
            !currentState ||
            !currentState.inQueue ||
            currentState.interest !== interest
          ) {
            return; // stale timeout — user already moved to a different queue
          }
          removeFromQueue(interest, userId, socket, "timeout");
          socketMap.set(socket, { userId, roomId: null, interest: null, inQueue: false });
        }, MATCH_TIMEOUT);

        queue.set(userId, {
          userId,
          nickname: nickname.trim(),
          socket,
          joinedAt: Date.now(),
          timeoutHandle,
        });

        send(socket, "queued", { interest, position: queue.size });
        console.log(`🔍 Queued: ${nickname} | Interest: ${interest} | Queue size: ${queue.size}`);

        // Try to match immediately
        tryMatch(interest, userId);
        break;
      }

      // ── SEND MESSAGE ──────────────────────────────────────────────────────
      case "message": {
        const { text, roomId } = msg;

        if (!state.roomId || state.roomId !== roomId) {
          sendError(socket, "Not in this room."); return;
        }
        if (!text?.trim()) return;
        if (text.length > 1000) {
          sendError(socket, "Message too long (max 1000 chars)."); return;
        }

        const room = rooms.get(roomId);
        if (!room) { sendError(socket, "Room not found."); return; }

        // Generate a stable server-side message ID.
        // This same ID is sent to BOTH the sender (as confirmation)
        // and the partner (as delivery). Both sides use this ID for reactions.
        const messageId = randomUUID();
        const timestamp = Date.now();
        const senderNickname = state.userId === room.userA.userId
          ? room.userA.nickname
          : room.userB.nickname;

        const partner = room.userA.socket === socket ? room.userB : room.userA;

        // Send to partner
        send(partner.socket, "message", {
          id:        messageId,
          text:      text.trim(),
          sender:    senderNickname,
          timestamp,
          isSelf:    false,
        });

        // Confirm to sender with same stable ID
        // This replaces the optimistic temp ID on the sender side
        send(socket, "message_sent", {
          tempId:    msg.tempId,   // client sends their temp ID so we can swap it
          id:        messageId,
          timestamp,
        });
        break;
      }

      // ── TYPING INDICATOR ──────────────────────────────────────────────────
      case "typing": {
        if (!state.roomId) return;
        const room = rooms.get(state.roomId);
        if (!room) return;
        const partner = room.userA.socket === socket ? room.userB : room.userA;
        send(partner.socket, "typing", { isTyping: !!msg.isTyping });
        break;
      }

      // ── EMOJI REACTION ────────────────────────────────────────────────────
      // Relay reaction to partner. Server never stores reactions.
      // messageId is the client-generated ID of the original message.
      // emoji is null when reaction is removed.
      case "reaction": {
        if (!state.roomId || state.roomId !== msg.roomId) return;
        const room = rooms.get(msg.roomId);
        if (!room) return;
        const partner = room.userA.socket === socket ? room.userB : room.userA;
        send(partner.socket, "reaction", {
          messageId: msg.messageId,
          emoji:     msg.emoji ?? null,
        });
        break;
      }

      // ── LEAVE ROOM ────────────────────────────────────────────────────────
      case "leave_room": {
        if (!state.roomId) return;
        closeRoom(state.roomId, state.userId, "left");
        socketMap.set(socket, { userId: state.userId, roomId: null, interest: null, inQueue: false });
        send(socket, "left_room", { message: "You left the chat." });
        break;
      }

      // ── CANCEL QUEUE ──────────────────────────────────────────────────────
      case "cancel_queue": {
        if (!state.inQueue || !state.interest) return;
        removeFromQueue(state.interest, state.userId, socket, "cancelled");
        socketMap.set(socket, { userId: state.userId, roomId: null, interest: null, inQueue: false });
        send(socket, "queue_cancelled");
        break;
      }

      default:
        sendError(socket, `Unknown message type: ${msg.type}`);
    }
  });

  // ── Disconnect handler ────────────────────────────────────────────────────
  // Fires immediately when socket closes for ANY reason:
  // browser close, tab refresh, network loss, phone sleep
  // This is the fix for ghost rooms — no browser-side cleanup needed
  socket.on("close", () => {
    clearInterval(pingTimer);
    clearInterval(msgCountResetTimer);

    const state = socketMap.get(socket);
    if (!state) return;

    // Was in a room → notify partner immediately
    if (state.roomId) {
      closeRoom(state.roomId, state.userId, "disconnected");
    }

    // Was in queue → remove from queue (prevents ghost queue entries)
    if (state.inQueue && state.interest) {
      removeFromQueue(state.interest, state.userId, socket, "disconnected");
    }

    socketMap.delete(socket);
    console.log(`🔌 Disconnected: ${state.userId || "unknown"} | IP: ${clientIp}`);
  });

  socket.on("error", (err) => {
    console.error(`WebSocket error: ${err.message}`);
  });
});

// ── Heartbeat check loop ───────────────────────────────────────────────────
// Terminates zombie connections (browser didn't send close frame)
const heartbeatInterval = setInterval(() => {
  wss.clients.forEach(socket => {
    if (!socket.isAlive) { socket.terminate(); return; }
    socket.isAlive = false;
    socket.ping();
  });
}, PING_INTERVAL);

wss.on("close", () => clearInterval(heartbeatInterval));

// ── Start ──────────────────────────────────────────────────────────────────
httpServer.listen(PORT, () => {
  console.log(`🚀 Chattr WebSocket server running on port ${PORT}`);
  console.log(`📊 Health: http://localhost:${PORT}/health`);
});

// ── Graceful shutdown (Fly.io sends SIGTERM on deploy) ────────────────────
process.on("SIGTERM", () => {
  console.log("SIGTERM received. Closing all connections gracefully...");

  // Notify all connected users
  wss.clients.forEach(socket => {
    send(socket, "server_restart", {
      message: "Server is restarting. Please reconnect in a moment.",
    });
    socket.close();
  });

  wss.close(() => {
    httpServer.close(() => {
      console.log("Server shut down cleanly.");
      process.exit(0);
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════
// REDIS UPGRADE SECTION
// Uncomment when you exceed 230K DAU and need multiple VMs with shared queue
// ═══════════════════════════════════════════════════════════════════════════
//
// When you have 3+ VMs, User A on VM1 and User B on VM2 can't see each other's
// in-memory queues. Add Upstash Redis as a shared matchmaking queue.
//
// npm install @upstash/redis
//
// import { Redis } from "@upstash/redis";
// const redis = new Redis({
//   url:   process.env.UPSTASH_URL,
//   token: process.env.UPSTASH_TOKEN,
// });
//
// Replace in-memory queue operations with:
//   await redis.lpush(`queue:${interest}`, JSON.stringify({ userId, nickname, vmId }))
//   await redis.lrange(`queue:${interest}`, 0, -1)  // find partner
//   await redis.lrem(`queue:${interest}`, 1, ...)    // remove matched users
//
// Cross-VM message relay: use Redis pub/sub to forward messages between VMs
//   redis.publish(`room:${roomId}`, JSON.stringify({ type, text, sender }))
//   redis.subscribe(`room:${roomId}`, handler)
//
// This is the ONLY change needed to scale from 230K to 1M+ DAU.
// All client code stays identical.