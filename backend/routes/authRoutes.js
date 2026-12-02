const express         = require("express");
const User            = require("../models/User");
const { signToken }   = require("../utils/token");

const router = express.Router();


  //  POST /api/auth/register
  //  Body: { name, email, password, phone? }

router.post("/register", async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: "Name, email and password are required" });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }

    const exists = await User.findOne({ email: String(email).toLowerCase() });
    if (exists) {
      return res.status(400).json({ success: false, message: "Email already registered" });
    }

    /* Hashed automatically by the pre-save hook */
    const user = await User.create({ name, email, password, phone });

    res.status(201).json({
      success: true,
      message: "Registration successful",
      token:   signToken(user),
      user:    user.toSafeJSON(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


  //  POST /api/auth/login
  //  Body: { email, password }

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required" });
    }

    const user = await User.findOne({ email: String(email).toLowerCase() });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    res.json({
      success: true,
      message: "Login successful",
      token:   signToken(user),
      user: {
        _id:   user._id,
        name:  user.name,
        email: user.email,
        role:  user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

  //  GET /api/auth/profile?userId=...

router.get("/profile", async (req, res) => {
  try {
    const user = await User.findById(req.query.userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, message: "Profile loaded", data: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT /api/auth/profile   Body: { userId, ...fields }
══════════════════════════════════════════════════════════ */
router.put("/profile", async (req, res) => {
  try {
    const { userId, name, phone, address, password } = req.body;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });

    if (name)    user.name  = name;
    if (phone !== undefined) user.phone = phone;
    if (address) {
      user.address = {
        street:  address.street  ?? user.address.street,
        city:    address.city    ?? user.address.city,
        state:   address.state   ?? user.address.state,
        pincode: address.pincode ?? user.address.pincode,
      };
    }
    if (password) {
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
      }
      user.password = password; /* hashed by pre-save hook */
    }

    await user.save();
    res.json({ success: true, message: "Profile updated", data: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/auth/logout — client just clears its stored user.
══════════════════════════════════════════════════════════ */
router.post("/logout", (req, res) => {
  res.json({ success: true, message: "Logged out successfully" });
});

module.exports = router;
