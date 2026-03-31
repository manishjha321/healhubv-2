/**
 * backend/routes/videoSDK.js
 *
 * POST /api/videosdk/create-room   — create a VideoSDK meeting room
 * POST /api/videosdk/get-token     — generate participant JWT token
 */

const express = require("express");
const axios   = require("axios");
const jwt     = require("jsonwebtoken");

const router = express.Router();

const { VIDEOSDK_API_KEY, VIDEOSDK_SECRET_KEY } = process.env;

// ── Generate a VideoSDK service token (server-side) ──────────
function generateServiceToken() {
  const payload = {
    apikey: VIDEOSDK_API_KEY,
    permissions: ["allow_join", "allow_mod"],
    version: 2,
  };
  return jwt.sign(payload, VIDEOSDK_SECRET_KEY, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

// ── POST /api/videosdk/create-room ───────────────────────────
router.post("/create-room", async (req, res) => {
  try {
    const token = generateServiceToken();

    const response = await axios.post(
      "https://api.videosdk.live/v2/rooms",
      {},
      {
        headers: {
          Authorization: token,
          "Content-Type": "application/json",
        },
      }
    );

    res.json({
      success: true,
      roomId:  response.data.roomId,
    });
  } catch (err) {
    console.error("[VideoSDK] create-room error:", err.message);
    res.status(500).json({ error: "Failed to create video room" });
  }
});

// ── POST /api/videosdk/get-token ─────────────────────────────
// Generate a scoped participant token
router.post("/get-token", async (req, res) => {
  try {
    const { participantId, roomId, role = "VIEWER" } = req.body;

    const payload = {
      apikey:      VIDEOSDK_API_KEY,
      permissions: role === "HOST"
        ? ["allow_join", "allow_mod"]
        : ["allow_join"],
      participantId: participantId || `participant_${Date.now()}`,
      roomId,
      version: 2,
    };

    const token = jwt.sign(payload, VIDEOSDK_SECRET_KEY, {
      algorithm: "HS256",
      expiresIn: "2h",
    });

    res.json({ success: true, token });
  } catch (err) {
    console.error("[VideoSDK] get-token error:", err.message);
    res.status(500).json({ error: "Failed to generate token" });
  }
});

module.exports = router;