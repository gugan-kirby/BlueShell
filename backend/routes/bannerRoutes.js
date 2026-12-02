const express       = require("express");
const Banner        = require("../models/Banner");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/banners/all — every banner incl. disabled (admin)
══════════════════════════════════════════════════════════ */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const banners = await Banner.find().sort({ displayOrder: 1, createdAt: -1 });
    res.json({ success: true, message: "All banners", data: banners });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/banners — ACTIVE banners only (homepage slider)
   Sorted by displayOrder. Loaded dynamically by the frontend.
══════════════════════════════════════════════════════════ */
router.get("/", async (req, res) => {
  try {
    const banners = await Banner.find({ status: "Active" }).sort({ displayOrder: 1, createdAt: -1 });
    res.json({ success: true, message: "Banners loaded", data: banners });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/banners/:id
══════════════════════════════════════════════════════════ */
router.get("/:id", async (req, res) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) return res.status(404).json({ success: false, message: "Banner not found" });
    res.json({ success: true, message: "Banner loaded", data: banner });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/banners — create
══════════════════════════════════════════════════════════ */
router.post("/", ...adminOnly, async (req, res) => {
  try {
    const { title, image } = req.body;
    if (!title || !image) {
      return res.status(400).json({ success: false, message: "Title and image are required" });
    }
    const banner = await Banner.create(req.body);
    res.status(201).json({ success: true, message: "Banner created successfully", data: banner });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/banners/:id — update / toggle status
══════════════════════════════════════════════════════════ */
const updateBanner = async (req, res) => {
  try {
    const banner = await Banner.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!banner) return res.status(404).json({ success: false, message: "Banner not found" });
    res.json({ success: true, message: "Banner updated successfully", data: banner });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
router.put("/:id", ...adminOnly, updateBanner);
router.patch("/:id", ...adminOnly, updateBanner);

/* ══════════════════════════════════════════════════════════
   DELETE /api/banners/:id
══════════════════════════════════════════════════════════ */
router.delete("/:id", ...adminOnly, async (req, res) => {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) return res.status(404).json({ success: false, message: "Banner not found" });
    res.json({ success: true, message: "Banner deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
