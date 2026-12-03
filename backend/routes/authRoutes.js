const express                                           = require("express");
const bcrypt                                            = require("bcryptjs");
const User                                              = require("../models/User");
const { signToken }                                     = require("../utils/token");
const { authenticate }                                  = require("../middleware/auth");
const { loginLimiter, registerLimiter, profileLimiter } = require("../middleware/rateLimit");
const { isEmail }                                       = require("../utils/email");
const { sendError }                                     = require("../utils/http");

const router = express.Router();

/* Compared against when the email is unknown, so both login failures cost one bcrypt round
   (same cost factor as the User model) and response time doesn't reveal which emails exist */
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", 10);


  //  POST /api/auth/register
  //  Body: { name, email, password, phone? }

router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { name, password, phone } = req.body;
    const rawEmail = req.body.email;
    if ([name, rawEmail, password].some((v) => typeof v !== "string") || !name.trim() || !rawEmail.trim() || !password) {
      return res.status(400).json({ success: false, message: "Name, email and password are required" });
    }
    const email = rawEmail.trim();
    if (!isEmail(email)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address" });
    }
    if (phone !== undefined && phone !== null && (typeof phone !== "string" || phone.length > 20)) {
      return res.status(400).json({ success: false, message: "Phone must be at most 20 characters" });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    /* Hashed automatically by the pre-save hook */
    const user = await User.create({ name, email, password, phone });

    res.status(201).json({
      success: true,
      message: "Registration successful",
      token:   signToken(user),
      user:    user.toSafeJSON(),
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }
    if (err?.name === "ValidationError" || err?.name === "CastError") {
      return res.status(400).json({ success: false, message: "Invalid registration data" });
    }
    return sendError(res, err); /* logs and returns a generic 500 */
  }
});


  //  POST /api/auth/login
  //  Body: { email, password }

router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    let ok = false;
    if (user) ok = await user.matchPassword(password);
    else await bcrypt.compare(password, DUMMY_HASH); /* equalise timing with the known-email path */
    if (!ok) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    res.json({
      success: true,
      message: "Login successful",
      token:   signToken(user),
      user: {
        _id:   user._id,
        name:  user.name,
        email: user.email,
        role:  user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* GET /api/auth/profile — the signed-in user's profile */
router.get("/profile", authenticate, (req, res) => {
  res.json({ success: true, message: "Profile loaded", data: req.user.toSafeJSON() });
});

/* PUT /api/auth/profile — update the signed-in user
   Body: { name?, phone?, address?, password?, currentPassword? }
   A password change returns a fresh token; older tokens are revoked. */
router.put("/profile", authenticate, profileLimiter, async (req, res) => {
  const { name, phone, address, password, currentPassword } = req.body;
  const bad = (message) => res.status(400).json({ success: false, message });

  try {
    /* ── Validate first: nothing is changed unless the whole request is valid ── */
    if (name !== undefined && (typeof name !== "string" || !name.trim())) return bad("Name must be a non-empty string");
    if (phone !== undefined && typeof phone !== "string") return bad("Phone must be a string");
    if (address !== undefined) {
      const fields = ["street", "city", "state", "pincode"];
      const isPlainObject = address !== null && typeof address === "object" && !Array.isArray(address);
      if (!isPlainObject || fields.some((f) => address[f] !== undefined && typeof address[f] !== "string")) {
        return bad("Address fields must be strings");
      }
    }
    if (password !== undefined) {
      if (typeof password !== "string" || password.length < 6) return bad("Password must be a string of at least 6 characters");
      /* 400, not 401: a mistyped current password must not end the session */
      if (typeof currentPassword !== "string" || !(await req.user.matchPassword(currentPassword))) {
        res.locals.badCurrentPassword = true; /* counted by profileLimiter */
        return bad("Current password is incorrect");
      }
    }

    const user = req.user;
    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) {
      user.address = {
        street:  address.street  ?? user.address.street,
        city:    address.city    ?? user.address.city,
        state:   address.state   ?? user.address.state,
        pincode: address.pincode ?? user.address.pincode,
      };
    }
    if (password !== undefined) user.password = password; /* hashed + tokenVersion bumped in pre-save */

    await user.save();
    res.json({
      success: true,
      message: "Profile updated",
      ...(password !== undefined && { token: signToken(user) }),
      data:    user.toSafeJSON(),
    });
  } catch (err) {
    if (err.name === "VersionError") {
      return res.status(409).json({ success: false, message: "Profile was changed elsewhere. Please retry." });
    }
    if (err.name === "ValidationError" || err.name === "CastError") return bad("Invalid profile data");
    res.status(500).json({ success: false, message: "Could not update profile" });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/auth/logout — client just clears its stored user.
══════════════════════════════════════════════════════════ */
router.post("/logout", (req, res) => {
  res.json({ success: true, message: "Logged out successfully" });
});

module.exports = router;
