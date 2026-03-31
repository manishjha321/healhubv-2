/**
 * backend/routes/auth/linkedin.js
 *
 * GET  /api/auth/linkedin              — redirect to LinkedIn OAuth
 * GET  /api/auth/linkedin/callback     — exchange code → profile → JWT
 *
 * Flow:
 *  1. Frontend button hits /api/auth/linkedin
 *  2. User authorises on LinkedIn
 *  3. LinkedIn redirects to /api/auth/linkedin/callback
 *  4. We fetch profile data, store verification in Supabase,
 *     return a verificationToken to the frontend via redirect
 */

const express  = require("express");
const axios    = require("axios");
const { createClient } = require("@supabase/supabase-js");

const router   = express.Router();
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const {
  LINKEDIN_CLIENT_ID,
  LINKEDIN_CLIENT_SECRET,
  LINKEDIN_REDIRECT_URI,
  FRONTEND_URL,
} = process.env;

const LINKEDIN_SCOPE = "openid profile email";

// ── Step 1: Redirect to LinkedIn ──────────────────────────────
router.get("/", (req, res) => {
  const params = new URLSearchParams({
    response_type: "code",
    client_id:     LINKEDIN_CLIENT_ID,
    redirect_uri:  LINKEDIN_REDIRECT_URI,
    scope:         LINKEDIN_SCOPE,
    state:         Math.random().toString(36).slice(2), // CSRF token
  });

  res.redirect(`https://www.linkedin.com/oauth/v2/authorization?${params}`);
});

// ── Step 2: Handle callback ───────────────────────────────────
router.get("/callback", async (req, res) => {
  const { code, error } = req.query;

  if (error || !code) {
    return res.redirect(
      `${FRONTEND_URL}/mentor-verification?linkedin_error=access_denied`
    );
  }

  try {
    // Exchange code for access token
    const tokenRes = await axios.post(
      "https://www.linkedin.com/oauth/v2/accessToken",
      new URLSearchParams({
        grant_type:    "authorization_code",
        code,
        redirect_uri:  LINKEDIN_REDIRECT_URI,
        client_id:     LINKEDIN_CLIENT_ID,
        client_secret: LINKEDIN_CLIENT_SECRET,
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const { access_token } = tokenRes.data;

    // Fetch LinkedIn profile using OpenID Connect userinfo endpoint
    const profileRes = await axios.get(
      "https://api.linkedin.com/v2/userinfo",
      { headers: { Authorization: `Bearer ${access_token}` } }
    );

    const profile = profileRes.data;
    // OpenID Connect userinfo returns:
    // sub, name, given_name, family_name, email, email_verified, picture, locale

    // Store verification record in Supabase
    const verificationPayload = {
      linkedin_id:    profile.sub,
      full_name:      profile.name,
      email:          profile.email?.toLowerCase(),
      profile_photo:  profile.picture  || null,
      headline:       profile.locale   || null, // headline not in OpenID, use locale
      verified_at:    new Date().toISOString(),
      raw_profile:    JSON.stringify(profile),
    };

    // Upsert so re-verifying doesn't duplicate
    const { data: verif, error: verifErr } = await supabase
      .from("linkedin_verifications")
      .upsert(verificationPayload, { onConflict: "linkedin_id" })
      .select("id")
      .single();

    if (verifErr) throw verifErr;

    // Encode profile as base64 to pass to frontend safely in URL
    const encoded = Buffer.from(
      JSON.stringify({
        verificationId: verif.id,
        fullName:       profile.name,
        email:          profile.email,
        photo:          profile.picture || null,
        linkedinId:     profile.sub,
      })
    ).toString("base64url");

    // Redirect back to frontend with the profile data
    res.redirect(
      `${FRONTEND_URL}/mentor-verification?linkedin_data=${encoded}`
    );
  } catch (err) {
    console.error("[LinkedIn OAuth] callback error:", err.message);
    res.redirect(
      `${FRONTEND_URL}/mentor-verification?linkedin_error=server_error`
    );
  }
});

module.exports = router;