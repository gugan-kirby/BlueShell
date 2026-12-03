const express                                   = require("express");
const Contact                                   = require("../models/Contact");
const { adminOnly, authenticate, optionalAuth } = require("../middleware/auth");

const router = express.Router();

/* POST /api/contact
   Body: { name, email, subject, message } — linked to the user only when signed in */
router.post("/", optionalAuth, async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if ([name, email, subject, message].some((v) => typeof v !== "string" || !v.trim())) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const contact = await Contact.create({ name, email, subject, message, user: req.user?._id ?? null });
    res.status(201).json({ success: true, message: "Message sent successfully", data: contact });
  } catch (err) {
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
