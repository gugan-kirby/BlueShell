const express       = require("express");
const Category      = require("../models/Category");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/categories/all — every category incl. disabled
══════════════════════════════════════════════════════════ */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const categories = await Category.find().sort({ displayOrder: 1, name: 1 });
    res.json({ success: true, message: "All categories", data: categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/categories — active categories (storefront)
══════════════════════════════════════════════════════════ */
router.get("/", async (req, res) => {
  try {
    const categories = await Category.find({ status: "Active" }).sort({ displayOrder: 1, name: 1 });
    res.json({ success: true, message: "Categories loaded", data: categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/categories/:id
══════════════════════════════════════════════════════════ */
router.get("/:id", async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, message: "Category loaded", data: category });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/categories — create
══════════════════════════════════════════════════════════ */
router.post("/", ...adminOnly, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ success: false, message: "Category name is required" });

    const exists = await Category.findOne({ name: String(name).trim() });
    if (exists) return res.status(400).json({ success: false, message: "Category already exists" });

    const category = await Category.create(req.body);
    res.status(201).json({ success: true, message: "Category created successfully", data: category });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/categories/:id — update / toggle status
══════════════════════════════════════════════════════════ */
const updateCategory = async (req, res) => {
  try {
    const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, message: "Category updated successfully", data: category });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
router.put("/:id", ...adminOnly, updateCategory);
router.patch("/:id", ...adminOnly, updateCategory);

/* ══════════════════════════════════════════════════════════
   DELETE /api/categories/:id
══════════════════════════════════════════════════════════ */
router.delete("/:id", ...adminOnly, async (req, res) => {
  try {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, message: "Category deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
