const express                     = require("express");
const Product                     = require("../models/Product");
const { adminOnly, optionalAuth } = require("../middleware/auth");
const { sendError }               = require("../utils/http");

const router = express.Router();

const MAX_LIMIT = 100;

/* Integer in [min, max]; anything else (NaN, floats, arrays) falls back to the default */
function toInt(value, fallback, min, max) {
  const n = Number(value);
  return typeof value === "string" && Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/* ══════════════════════════════════════════════════════════
   GET /api/products
   Query: category, search, sort, page, limit, minPrice, maxPrice, rating, brand, status
   Public list with search / filter / sort / pagination.
══════════════════════════════════════════════════════════ */
router.get("/", optionalAuth, async (req, res) => {
  try {
    const {
      category, search, sort,
      minPrice, maxPrice, rating, brand, status,
    } = req.query;
    if ((status !== undefined && typeof status !== "string") || (search !== undefined && typeof search !== "string")) {
      return res.status(400).json({ success: false, message: "status and search must be strings" });
    }
    if ((category !== undefined && typeof category !== "string") || (brand !== undefined && typeof brand !== "string")) {
      return res.status(400).json({ success: false, message: "category and brand must be strings" });
    }
    const page  = toInt(req.query.page, 1, 1, Number.MAX_SAFE_INTEGER);
    const limit = toInt(req.query.limit, 12, 1, MAX_LIMIT);

    /* Only admins may choose a status (admin tables pass "All"); everyone else sees Active only */
    const isAdmin = req.user?.role === "admin";
    const filter = isAdmin && status ? {} : { status: "Active" };
    if (isAdmin && status && status !== "All") filter.status = status;
    if (category && category !== "All") filter.category = category;
    if (brand   && brand   !== "All") filter.brand = brand;
    if (search) filter.$text = { $search: search.slice(0, 200) };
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
    const sortOption = Object.hasOwn(sortMap, sort) ? sortMap[sort] : {};

    const skip  = (page - 1) * limit;
    const total = await Product.countDocuments(filter);
    const products = await Product.find(filter)
      .sort(sortOption)
      .skip(skip)
      .limit(limit);

    res.json({
      success: true,
      message: "Products loaded",
      data: {
        products,
        page:       page,
        totalPages: Math.ceil(total / limit) || 1,
        total,
      },
    });
  } catch (err) {
    sendError(res, err);
  }
});

/* ── Specific paths MUST be registered before /:id ── */

router.get("/all", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ createdAt: -1 });
    res.json({ success: true, message: "All products", data: { products, total: products.length } });
  } catch (err) {
    sendError(res, err);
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
    sendError(res, err);
  }
});

router.get("/featured", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ rating: -1 }).limit(8);
    res.json({ success: true, message: "Featured products", data: products });
  } catch (err) {
    sendError(res, err);
  }
});

router.get("/best-sellers", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ reviews: -1 }).limit(8);
    res.json({ success: true, message: "Best sellers", data: products });
  } catch (err) {
    sendError(res, err);
  }
});

router.get("/new-arrivals", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active" }).sort({ createdAt: -1 }).limit(8);
    res.json({ success: true, message: "New arrivals", data: products });
  } catch (err) {
    sendError(res, err);
  }
});

router.get("/deals", async (req, res) => {
  try {
    const products = await Product.find({ status: "Active", discount: { $gte: 20 } }).sort({ discount: -1 });
    res.json({ success: true, message: "Deals", data: products });
  } catch (err) {
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/products/:id
══════════════════════════════════════════════════════════ */
router.get("/:id", optionalAuth, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product || (product.status !== "Active" && req.user?.role !== "admin")) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, message: "Product loaded", data: product });
  } catch (err) {
    sendError(res, err);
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
    sendError(res, err);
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
    sendError(res, err);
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
    sendError(res, err);
  }
});

module.exports = router;
