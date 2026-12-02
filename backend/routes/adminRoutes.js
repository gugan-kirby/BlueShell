const express  = require("express");
const Product  = require("../models/Product");
const Order    = require("../models/Order");
const User     = require("../models/User");
const Cart     = require("../models/Cart");
const Wishlist = require("../models/Wishlist");

const router = express.Router();

/*GET /api/admin/stats — dashboard overview numbers*/
router.get("/stats", async (req, res) => {
  try {
    const [totalProducts, totalOrders, totalCustomers] = await Promise.all([
      Product.countDocuments(),
      Order.countDocuments(),
      User.countDocuments({ role: "user" }),
    ]);

    const orders = await Order.find();

    const totalRevenue = orders
      .filter((o) => o.status !== "Cancelled")
      .reduce((s, o) => s + o.totalPrice, 0);

    const pendingOrders   = orders.filter((o) => ["Pending", "Confirmed", "Processing"].includes(o.status)).length;
    const completedOrders = orders.filter((o) => o.status === "Delivered").length;

    const wishlists = await Wishlist.find();
    const wishlistItems = wishlists.reduce((s, w) => s + w.products.length, 0);

    const carts = await Cart.find();
    const cartItems = carts.reduce(
      (s, c) => s + c.items.reduce((si, i) => si + i.quantity, 0),
      0
    );

    /* Recent activity for the dashboard */
    const recentOrders = await Order.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("user", "name email");

    const lowStock = await Product.countDocuments({ stock: { $lte: 10 }, status: "Active" });

    res.json({
      success: true,
      message: "Stats loaded",
      data: {
        stats: {
          totalProducts,
          totalOrders,
          totalCustomers,
          totalRevenue:   Math.round(totalRevenue),
          pendingOrders,
          completedOrders,
          wishlistItems,
          cartItems,
          cancelledOrders: orders.filter((o) => o.status === "Cancelled").length,
          shippedOrders:   orders.filter((o) => ["Shipped", "Out for Delivery"].includes(o.status)).length,
          lowStockProducts: lowStock,
        },
        recentOrders,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
