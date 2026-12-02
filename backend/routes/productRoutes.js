const express       = require("express");
const Product       = require("../models/Product");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/products
   Query: category, search, sort, page, limit, minPrice, maxPrice, rating, brand, status
   Public list with search / filter / sort / pagination.
══════════════════════════════════════════════════════════ */
router.get("/", async (req, res) => {
  try {
    const {
      category, search, sort,
      page = 1, limit = 12,
      minPrice, maxPrice, rating, brand, status,
    } = req.query;

    /* Admin tables may pass status; storefront defaults to Active only */
    const filter = status ? {} : { status: "Active" };
    if (status && status !== "All") filter.status = status;
    if (category && category !== "All") filter.category = category;
    if (brand   && brand   !== "All") filter.brand = brand;
    if (search) filter.$text = { $search: search };
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }
    if (rating) filter.rating = { $gte: Number(rating) };

    const sortMap = {
      "price-low":  { price: 1 },
      "price-high": { price: -1 },
      "rating":     { rating: -1 },
      "name":       { name: 1 },
      "newest":     { createdAt: -1 },
      "featured":   {},
    };
    const sortOption = sortMap[sort] || {};

    const skip  = (Number(page) - 1) * Number(limit);
    const total = await Product.countDocuments(filter);
    const products = await Product.find(filter)
      .sort(sortOption)
      .skip(skip)
      .limit(Number(limit));

    res.json({
      success: true,
      message: "Products loaded",
      data: {
        products,
        page:       Number(page),
        totalPages: Math.ceil(total / Number(limit)) || 1,
        total,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ── Specific paths MUST be registered before /:id ── */

router.get("/all", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ createdAt: -1 });
    res.json({ success: true, message: "All products", data: { products, total: products.length } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/categories", async (req, res) => {
  try {
    const cats = await Product.aggregate([
      { $match: { status: "Active" } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    res.json({ success: true, message: "Categories", data: cats.map((c) => ({ name: c._id, count: c.count })) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/featured", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ rating: -1 }).limit(8);
    res.json({ success: true, message: "Featured products", data: products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/best-sellers", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ reviews: -1 }).limit(8);
    res.json({ success: true, message: "Best sellers", data: products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/new-arrivals", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ createdAt: -1 }).limit(8);
    res.json({ success: true, message: "New arrivals", data: products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get("/deals", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active", discount: { $gte: 20 } }).sort({ discount: -1 });
    res.json({ success: true, message: "Deals", data: products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/products/:id
══════════════════════════════════════════════════════════ */
router.get("/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, message: "Product loaded", data: product });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/products — create
══════════════════════════════════════════════════════════ */
router.post("/", ...adminOnly, async (req, res) => {
  try {
    const { name, category, price, image } = req.body;
    if (!name || !category || price === undefined || !image) {
      return res.status(400).json({ success: false, message: "Name, category, price and image are required" });
    }
    const product = await Product.create(req.body);
    res.status(201).json({ success: true, message: "Product created successfully", data: product });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/products/:id — full or partial update
══════════════════════════════════════════════════════════ */
const updateProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, message: "Product updated successfully", data: product });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
router.put("/:id", ...adminOnly, updateProduct);
router.patch("/:id", ...adminOnly, updateProduct);

/* ══════════════════════════════════════════════════════════
   DELETE /api/products/:id
══════════════════════════════════════════════════════════ */
router.delete("/:id", ...adminOnly, async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, message: "Product deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
