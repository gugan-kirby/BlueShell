const express       = require("express");
const Contact       = require("../models/Contact");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

/*POST /api/contact
   Body: { name, email, subject, message, userId? }*/
router.post("/", async (req, res) => {
  try {
    const { name, email, subject, message, userId } = req.body;
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const contact = await Contact.create({ name, email, subject, message, user: userId || undefined });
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

/*  GET /api/contact?userId=... — messages from one user */
router.get("/", async (req, res) => {
  try {
    if (!req.query.userId) {
      return res.status(400).json({ success: false, message: "userId query param is required" });
    }
    const contacts = await Contact.find({ user: req.query.userId }).sort({ createdAt: -1 });
    res.json({ success: true, message: "Messages loaded", data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
