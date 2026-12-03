const express                                   = require("express");
const Contact                                   = require("../models/Contact");
const { adminOnly, authenticate, optionalAuth } = require("../middleware/auth");
const { contactLimiter }                        = require("../middleware/rateLimit");

const router = express.Router();

/* Groups cannot overlap (no "." inside a label), so matching stays linear */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

/* POST /api/contact
   Body: { name, email, subject, message } — linked to the user only when signed in */
router.post("/", contactLimiter, optionalAuth, async (req, res) => {
  try {
    const fields = { name: req.body.name, email: req.body.email, subject: req.body.subject, message: req.body.message };
    if (Object.values(fields).some((v) => typeof v !== "string" || !v.trim())) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }
    const { name, email, subject, message } = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.trim()]));

    /* Length first, so the regex never runs on oversized input */
    const tooLong = Object.keys(Contact.LIMITS).filter((k) => fields[k].trim().length > Contact.LIMITS[k]);
    if (tooLong.length) {
      return res.status(400).json({ success: false, message: `Too long: ${tooLong.join(", ")}` });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ success: false, message: "A valid email is required" });
    }

    const contact = await Contact.create({ name, email, subject, message, user: req.user?._id ?? null });
    res.status(201).json({ success: true, message: "Message sent successfully", data: contact });
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ success: false, message: "Invalid contact message" });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

/* GET /api/contact/all — all messages (admin dashboard) */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 });
    res.json({ success: true, message: "Messages loaded", data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* GET /api/contact — the signed-in user's own messages */
router.get("/", authenticate, async (req, res) => {
  try {
    const contacts = await Contact.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, message: "Messages loaded", data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
