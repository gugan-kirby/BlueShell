const express         = require("express");
const User            = require("../models/User");
const Order           = require("../models/Order");
const { escapeRegex } = require("../utils/regex");

const router = express.Router();

/*  GET /api/customers — list customers (admin dashboard) Query: search, role*/
router.get("/", async (req, res) => {
  try {
    const { search, role } = req.query;
    const filter = {};
    if (role !== undefined && typeof role !== "string") {
      return res.status(400).json({ success: false, message: "role must be a string" });
    }
    if (role && role !== "All") filter.role = role;
    if (search !== undefined && typeof search !== "string") {
      return res.status(400).json({ success: false, message: "search must be a string" });
    }
    if (search) {
      const pattern = escapeRegex(search.slice(0, 100));
      filter.$or = [
        { name:  { $regex: pattern, $options: "i" } },
        { email: { $regex: pattern, $options: "i" } },
      ];
    }

    const users = await User.find(filter).select("-password").sort({ createdAt: -1 });

    /* Attach order count + total spent per customer */
    const withStats = await Promise.all(
      users.map(async (u) => {
        const orders = await Order.find({ user: u._id });
        return {
          ...u.toJSON(),
          orderCount: orders.length,
          totalSpent: orders
            .filter((o) => o.status !== "Cancelled")
            .reduce((s, o) => s + o.totalPrice, 0),
        };
      })
    );

    res.json({ success: true, message: "Customers loaded", data: withStats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/*  GET /api/customers/:id — one customer + their orders
══════════════════════════════════════════════════════════ */
router.get("/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");
    if (!user) return res.status(404).json({ success: false, message: "Customer not found" });
    const orders = await Order.find({ user: user._id }).sort({ createdAt: -1 });
    res.json({ success: true, message: "Customer loaded", data: { ...user.toJSON(), orders } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/customers/:id — update customer
══════════════════════════════════════════════════════════ */
const updateCustomer = async (req, res) => {
  try {
    const allowed = (({ name, email, phone, role }) => ({ name, email, phone, role }))(req.body);
    const user = await User.findByIdAndUpdate(req.params.id, allowed, { new: true, runValidators: true }).select("-password");
    if (!user) return res.status(404).json({ success: false, message: "Customer not found" });
    res.json({ success: true, message: "Customer updated successfully", data: user });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};
router.put("/:id", updateCustomer);
router.patch("/:id", updateCustomer);

/* ══════════════════════════════════════════════════════════
   DELETE /api/customers/:id — delete customer
══════════════════════════════════════════════════════════ */
router.delete("/:id", async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "Customer not found" });
    res.json({ success: true, message: "Customer deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
