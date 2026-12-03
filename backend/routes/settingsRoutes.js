const express       = require("express");
const Settings      = require("../models/Settings");
const { adminOnly } = require("../middleware/auth");
const { sendError } = require("../utils/http");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/settings — store settings
══════════════════════════════════════════════════════════ */
router.get("/", async (req, res) => {
  try {
    let doc = await Settings.findOne({ key: "store" });
    if (!doc) {
      doc = await Settings.create({
        key: "store",
        value: {
          storeName:     "BlueShell",
          supportEmail:  "support@blueshell.com",
          supportPhone:  "+91 98765 43210",
          currency:      "INR",
          freeDeliveryAbove: 999,
          deliveryFee:   99,
          gstPercent:    5,
          announcement:  "Free delivery on orders above ₹999",
        },
      });
    }
    res.json({ success: true, message: "Settings loaded", data: doc.value });
  } catch (err) {
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   PUT /api/settings — update store settings
   Body: { ...settings fields }
══════════════════════════════════════════════════════════ */
router.put("/", ...adminOnly, async (req, res) => {
  try {
    let doc = await Settings.findOne({ key: "store" });
    if (!doc) doc = new Settings({ key: "store", value: {} });
    doc.value = { ...doc.value, ...req.body };
    await doc.save();
    res.json({ success: true, message: "Settings updated successfully", data: doc.value });
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
