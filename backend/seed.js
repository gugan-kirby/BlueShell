require("dotenv").config();
const mongoose  = require("mongoose");
const connectDB = require("./config/db");
const Product   = require("./models/Product");
const User      = require("./models/User");
const Cart      = require("./models/Cart");
const Wishlist  = require("./models/Wishlist");
const Order     = require("./models/Order");
const Payment   = require("./models/Payment");
const Banner    = require("./models/Banner");
const Category  = require("./models/Category");
const Settings  = require("./models/Settings");
const Contact   = require("./models/Contact");

/* ── Product images (Unsplash) ── */
const PRODUCT_IMAGES = {
  watch1:          "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=85&fit=crop",
  watch2:          "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=600&q=85&fit=crop",
  earbuds:         "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&q=85&fit=crop",
  speaker:         "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600&q=85&fit=crop",
  menshirt:        "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=600&q=85&fit=crop",
  menchino:        "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=600&q=85&fit=crop",
  menjacket:       "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600&q=85&fit=crop",
  womendress:      "https://images.unsplash.com/photo-1572804013427-4d7ca7268217?w=600&q=85&fit=crop",
  womenblouse:     "https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?w=600&q=85&fit=crop",
  womenjeans:      "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=600&q=85&fit=crop",
  shoe1:           "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=85&fit=crop",
  shoe2:           "https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=600&q=85&fit=crop",
  shoe3:           "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=600&q=85&fit=crop",
  wallet:          "https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&q=85&fit=crop",
  sunglasses:      "https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=600&q=85&fit=crop",
  totebag:         "https://images.unsplash.com/photo-1614179924047-e1ab49a0a0cf?w=600&q=85&fit=crop",
  serum:           "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600&q=85&fit=crop",
  lotion:          "https://images.unsplash.com/photo-1601049676869-702ea24cfd58?w=600&q=85&fit=crop",
  pourover:        "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&q=85&fit=crop",
  throw:           "https://images.unsplash.com/photo-1600369672770-985fd30004eb?w=600&q=85&fit=crop",
  yogamat:         "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600&q=85&fit=crop",
  dumbbell:        "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&q=85&fit=crop",
  samsung_s24:     "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=600&q=85&fit=crop",
  samsung_a55:     "https://images.unsplash.com/photo-1585060544812-6b45742d762f?w=600&q=85&fit=crop",
  iphone15pro:     "https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&q=85&fit=crop",
  iphone14:        "https://images.unsplash.com/photo-1663499482523-1c0c1bae4ce1?w=600&q=85&fit=crop",
  applewatch9:     "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600&q=85&fit=crop",
  applewatchultra: "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=600&q=85&fit=crop",
  ipadpro:         "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=600&q=85&fit=crop",
  samsungtab:      "https://images.unsplash.com/photo-1561154464-82e9adf32764?w=600&q=85&fit=crop",
  macbook:         "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=85&fit=crop",
  dell_xps:        "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=600&q=85&fit=crop",
  hp_gaming:       "https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=600&q=85&fit=crop",
  samsung_tv:      "https://images.unsplash.com/photo-1593784991095-a205069470b6?w=600&q=85&fit=crop",
  sony_tv:         "https://images.unsplash.com/photo-1461151304267-38535e780c79?w=600&q=85&fit=crop",
  ps5:             "https://images.unsplash.com/photo-1607853202273-797f1c22a38e?w=600&q=85&fit=crop",
  ps5_controller:  "https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=600&q=85&fit=crop",
  washing_machine: "https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=600&q=85&fit=crop",
  dyson_vacuum:    "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=85&fit=crop",
  instant_pot:     "https://images.unsplash.com/photo-1585515320310-259814833e62?w=600&q=85&fit=crop",
  air_fryer:       "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=600&q=85&fit=crop",
  refrigerator:    "https://images.unsplash.com/photo-1584568694244-14fbdf83bd30?w=600&q=85&fit=crop",
};

/* ── Catalog: 42 products ── */
const CATALOG = [
  { name: "Aurora Smart Watch",          category: "Electronics", price: 4999,   oldPrice: 6499,   discount: 23, rating: 4.8, reviews: 214, image: "watch1",          badge: "Best Seller" },
  { name: "Pulse Fitness Band",          category: "Electronics", price: 1799,   oldPrice: 2299,   discount: 22, rating: 4.5, reviews: 132, image: "watch2",          badge: "" },
  { name: "Nimbus Wireless Earbuds",     category: "Electronics", price: 2999,   oldPrice: 3999,   discount: 25, rating: 4.7, reviews: 301, image: "earbuds",         badge: "New" },
  { name: "Voyager Bluetooth Speaker",   category: "Electronics", price: 3499,   oldPrice: 4299,   discount: 18, rating: 4.6, reviews: 98,  image: "speaker",         badge: "" },
  { name: "Classic Oxford Shirt",        category: "Men",         price: 1299,   oldPrice: 1799,   discount: 28, rating: 4.4, reviews: 76,  image: "menshirt",        badge: "" },
  { name: "Tailored Chino Trousers",     category: "Men",         price: 1599,   oldPrice: 1999,   discount: 20, rating: 4.3, reviews: 54,  image: "menchino",        badge: "" },
  { name: "Everyday Bomber Jacket",      category: "Men",         price: 2799,   oldPrice: 3599,   discount: 22, rating: 4.6, reviews: 121, image: "menjacket",       badge: "Best Seller" },
  { name: "Linen Wrap Dress",            category: "Women",       price: 2199,   oldPrice: 2899,   discount: 24, rating: 4.7, reviews: 189, image: "womendress",      badge: "New" },
  { name: "Silk Blend Blouse",           category: "Women",       price: 1699,   oldPrice: 2199,   discount: 23, rating: 4.5, reviews: 88,  image: "womenblouse",     badge: "" },
  { name: "High-Rise Denim Jeans",       category: "Women",       price: 1899,   oldPrice: 2399,   discount: 21, rating: 4.4, reviews: 143, image: "womenjeans",      badge: "" },
  { name: "Trailblazer Running Shoes",   category: "Shoes",       price: 3299,   oldPrice: 4199,   discount: 21, rating: 4.8, reviews: 267, image: "shoe1",           badge: "Best Seller" },
  { name: "Urban Leather Sneakers",      category: "Shoes",       price: 3999,   oldPrice: 4999,   discount: 20, rating: 4.6, reviews: 156, image: "shoe2",           badge: "" },
  { name: "Classic Canvas Sneakers",     category: "Shoes",       price: 1999,   oldPrice: 2599,   discount: 23, rating: 4.3, reviews: 92,  image: "shoe3",           badge: "" },
  { name: "Everyday Leather Wallet",     category: "Accessories", price: 999,    oldPrice: 1399,   discount: 29, rating: 4.5, reviews: 112, image: "wallet",          badge: "" },
  { name: "Minimalist Sunglasses",       category: "Accessories", price: 1499,   oldPrice: 1999,   discount: 25, rating: 4.4, reviews: 87,  image: "sunglasses",      badge: "New" },
  { name: "Structured Tote Bag",         category: "Accessories", price: 2499,   oldPrice: 3199,   discount: 22, rating: 4.6, reviews: 134, image: "totebag",         badge: "" },
  { name: "Hydra Glow Face Serum",       category: "Beauty",      price: 899,    oldPrice: 1199,   discount: 25, rating: 4.7, reviews: 245, image: "serum",           badge: "Best Seller" },
  { name: "Botanical Body Lotion",       category: "Beauty",      price: 699,    oldPrice: 999,    discount: 30, rating: 4.5, reviews: 176, image: "lotion",          badge: "" },
  { name: "Ceramic Pour-Over Set",       category: "Home",        price: 1899,   oldPrice: 2399,   discount: 21, rating: 4.6, reviews: 68,  image: "pourover",        badge: "" },
  { name: "Woven Throw Blanket",         category: "Home",        price: 1599,   oldPrice: 2099,   discount: 24, rating: 4.5, reviews: 91,  image: "throw",           badge: "New" },
  { name: "Performance Yoga Mat",        category: "Sports",      price: 1299,   oldPrice: 1699,   discount: 24, rating: 4.7, reviews: 203, image: "yogamat",         badge: "" },
  { name: "Adjustable Dumbbell Set",     category: "Sports",      price: 4499,   oldPrice: 5499,   discount: 18, rating: 4.8, reviews: 158, image: "dumbbell",        badge: "Best Seller" },
  { name: "Samsung Galaxy S24 Ultra",    category: "Electronics", price: 124999, oldPrice: 134999, discount: 7,  rating: 4.9, reviews: 512, image: "samsung_s24",     badge: "Best Seller" },
  { name: "Samsung Galaxy A55 5G",       category: "Electronics", price: 32999,  oldPrice: 36999,  discount: 11, rating: 4.6, reviews: 278, image: "samsung_a55",     badge: "New" },
  { name: "Apple iPhone 15 Pro Max",     category: "Electronics", price: 159900, oldPrice: 169900, discount: 6,  rating: 4.9, reviews: 634, image: "iphone15pro",     badge: "Best Seller" },
  { name: "Apple iPhone 14",             category: "Electronics", price: 69999,  oldPrice: 79999,  discount: 13, rating: 4.7, reviews: 421, image: "iphone14",        badge: "" },
  { name: "Apple Watch Series 9 (45mm)", category: "Electronics", price: 44900,  oldPrice: 49900,  discount: 10, rating: 4.8, reviews: 349, image: "applewatch9",     badge: "New" },
  { name: "Apple Watch Ultra 2",         category: "Electronics", price: 89900,  oldPrice: 99900,  discount: 10, rating: 4.9, reviews: 187, image: "applewatchultra", badge: "Best Seller" },
  { name: 'Apple iPad Pro 12.9"',        category: "Electronics", price: 109900, oldPrice: 119900, discount: 8,  rating: 4.9, reviews: 298, image: "ipadpro",         badge: "Best Seller" },
  { name: "Samsung Galaxy Tab S9",       category: "Electronics", price: 74999,  oldPrice: 84999,  discount: 12, rating: 4.7, reviews: 214, image: "samsungtab",      badge: "" },
  { name: "Apple MacBook Air M3",        category: "Electronics", price: 114900, oldPrice: 124900, discount: 8,  rating: 4.9, reviews: 445, image: "macbook",         badge: "Best Seller" },
  { name: "Dell XPS 15 Laptop",          category: "Electronics", price: 139999, oldPrice: 154999, discount: 10, rating: 4.7, reviews: 312, image: "dell_xps",        badge: "" },
  { name: "HP Pavilion Gaming Laptop",   category: "Electronics", price: 74999,  oldPrice: 84999,  discount: 12, rating: 4.5, reviews: 267, image: "hp_gaming",       badge: "New" },
  { name: 'Samsung 65" 4K QLED TV',      category: "Electronics", price: 119999, oldPrice: 139999, discount: 14, rating: 4.8, reviews: 523, image: "samsung_tv",      badge: "Best Seller" },
  { name: 'Sony Bravia 55" OLED TV',     category: "Electronics", price: 149999, oldPrice: 169999, discount: 12, rating: 4.9, reviews: 389, image: "sony_tv",         badge: "" },
  { name: "Sony PlayStation 5",          category: "Electronics", price: 54990,  oldPrice: 59990,  discount: 8,  rating: 4.9, reviews: 876, image: "ps5",             badge: "Best Seller" },
  { name: "PS5 DualSense Controller",    category: "Electronics", price: 6490,   oldPrice: 7490,   discount: 13, rating: 4.8, reviews: 412, image: "ps5_controller",  badge: "" },
  { name: "LG 8 kg Front Load Washer",   category: "Home",        price: 49999,  oldPrice: 59999,  discount: 17, rating: 4.7, reviews: 234, image: "washing_machine", badge: "" },
  { name: "Dyson V15 Detect Vacuum",     category: "Home",        price: 59990,  oldPrice: 69990,  discount: 14, rating: 4.8, reviews: 198, image: "dyson_vacuum",    badge: "Best Seller" },
  { name: "Instant Pot Duo 7-in-1",      category: "Home",        price: 9999,   oldPrice: 12999,  discount: 23, rating: 4.8, reviews: 567, image: "instant_pot",     badge: "New" },
  { name: "Philips Air Fryer XXL",       category: "Home",        price: 12999,  oldPrice: 15999,  discount: 19, rating: 4.7, reviews: 445, image: "air_fryer",       badge: "Best Seller" },
  { name: "Whirlpool 265L Refrigerator", category: "Home",        price: 34999,  oldPrice: 41999,  discount: 17, rating: 4.6, reviews: 312, image: "refrigerator",    badge: "" },
];

function detectBrand(name) {
  const n = name.toLowerCase();
  if (n.includes("samsung")) return "Samsung";
  if (n.includes("apple") || n.includes("iphone") || n.includes("ipad") || n.includes("macbook")) return "Apple";
  if (n.includes("sony")) return "Sony";
  if (n.startsWith("lg")) return "LG";
  if (n.includes("dyson")) return "Dyson";
  if (n.includes("philips")) return "Philips";
  if (n.includes("whirlpool")) return "Whirlpool";
  if (n.includes("instant pot")) return "Instant Pot";
  if (n.includes("dell")) return "Dell";
  if (n.includes("hp")) return "HP";
  return "BlueShell";
}

function describe(p) {
  const map = {
    Electronics: "Premium tech engineered for everyday life. Comes with a 1-year warranty, fast charging support and seamless connectivity across all your devices.",
    Men:         "Tailored from breathable premium fabric with a modern regular fit. Easy to care for, all-day comfort, and a timeless addition to any wardrobe.",
    Women:       "Designed for effortless elegance — soft, flowy fabric with a flattering silhouette that transitions beautifully from day to evening.",
    Shoes:       "Lightweight cushioned sole with a breathable upper for superior comfort. Built to keep up with your busiest days, in style.",
    Accessories: "Refined everyday accessory crafted from quality materials with durable stitching and a premium finish.",
    Beauty:      "Dermatologically tested formula with natural actives. Free from parabens and sulfates — kind to skin, kind to the planet.",
    Home:        "Thoughtfully designed for modern homes. Durable, easy to maintain, and made from responsibly sourced materials.",
    Sports:      "Built for performance with high-grade materials that withstand intense training sessions. Perfect for beginners and pros alike.",
  };
  return map[p.category] || "Premium BlueShell quality for everyday living.";
}

const products = CATALOG.map((p) => ({
  ...p,
  image:       PRODUCT_IMAGES[p.image] || p.image,
  brand:       detectBrand(p.name),
  description: describe(p),
  stock:       [8, 15, 32, 48, 60, 75, 120][p.name.length % 7],
}));

/* ── Banners for the homepage slider ── */
const banners = [
  {
    title:        "Electronics Mega Sale",
    subtitle:     "Up to 40% OFF",
    description:  "Smartphones, laptops, TVs & more from top brands like Apple, Samsung and Sony.",
    image:        "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1600&q=90&fit=crop",
    buttonText:   "Shop Electronics",
    buttonUrl:    "categories.html?cat=Electronics",
    displayOrder: 1,
  },
  {
    title:        "New Arrivals Are Here",
    subtitle:     "Fresh drops every week",
    description:  "Be the first to explore the latest additions to the BlueShell collection.",
    image:        "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1600&q=90&fit=crop",
    buttonText:   "Explore New",
    buttonUrl:    "new-arrivals.html",
    displayOrder: 2,
  },
  {
    title:        "Fashion Collection",
    subtitle:     "Style that speaks",
    description:  "Trend-ready outfits for men & women — flat 25% off this weekend only.",
    image:        "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1600&q=90&fit=crop",
    buttonText:   "Shop Fashion",
    buttonUrl:    "shop.html",
    displayOrder: 3,
  },
  {
    title:        "Home Appliances Fest",
    subtitle:     "Upgrade your home",
    description:  "Washers, vacuums, kitchen essentials & more — EMI starts at ₹1,499/month.",
    image:        "https://images.unsplash.com/photo-1556228453-efd6c1ff04f6?w=1600&q=90&fit=crop",
    buttonText:   "Shop Appliances",
    buttonUrl:    "categories.html?cat=Home",
    displayOrder: 4,
  },
  {
    title:        "Special Offers",
    subtitle:     "Limited time deals",
    description:  "Extra savings on best sellers. Use coupon BLUESHELL10 for an extra 10% off!",
    image:        "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1600&q=90&fit=crop",
    buttonText:   "Grab Deals",
    buttonUrl:    "deals.html",
    displayOrder: 5,
  },
];

/* ── Categories matching the storefront nav ── */
const CATEGORY_IMAGES = {
  Men:         "https://images.unsplash.com/photo-1516257984-b1b4d707412e?w=600&q=85&fit=crop",
  Women:       "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=600&q=85&fit=crop",
  Shoes:       "https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=600&q=85&fit=crop",
  Accessories: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&q=85&fit=crop",
  Beauty:      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=600&q=85&fit=crop",
  Electronics: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=600&q=85&fit=crop",
  Home:        "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&q=85&fit=crop",
  Sports:      "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600&q=85&fit=crop",
};

const categories = [
  "Men", "Women", "Shoes", "Accessories", "Beauty", "Electronics", "Home", "Sports",
].map((name, i) => ({
  name,
  image:        CATEGORY_IMAGES[name],
  description:  `Shop the latest ${name.toLowerCase()} collection at BlueShell.`,
  displayOrder: i + 1,
}));

/* ══════════════════════════════════════════════════════════
   SEED
══════════════════════════════════════════════════════════ */
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("❌ ADMIN_EMAIL and ADMIN_PASSWORD must be set in backend/.env before seeding");
  process.exit(1);
}

const seedDB = async () => {
  await connectDB();
  try {
    console.log("Seeding database (full reset)...");

    /* Full reset — drop everything so counts are exact */
    const collections = ["products", "users", "carts", "wishlists", "orders", "payments", "banners", "categories", "settings", "contacts"];
    for (const c of collections) {
      await mongoose.connection.dropCollection(c).catch(() => {});
    }

    await Product.insertMany(products);
    console.log(`✅ Inserted ${products.length} products`);

    /* Required super-admin account */
    await User.create({
      name:     "Hariharan",
      email:    ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      role:     "admin",
      phone:    "+91 98765 43210",
    });
    console.log(`✅ Admin ready → ${ADMIN_EMAIL} (role: admin)`);

    /* Demo customer */
    await User.create({
      name:     "Demo User",
      email:    "demo@blueshell.com",
      password: "demo@1234",
      role:     "user",
      phone:    "+91 90000 00000",
      address:  { street: "42 Shell Street", city: "Chennai", state: "TN", pincode: "600001" },
    });
    console.log("✅ Demo user → demo@blueshell.com / demo@1234");

    await Banner.insertMany(banners);
    console.log(`✅ Inserted ${banners.length} homepage banners`);

    await Category.insertMany(categories);
    console.log(`✅ Inserted ${categories.length} categories`);

    await Settings.create({
      key: "store",
      value: {
        storeName:         "BlueShell",
        tagline:           "Premium Everyday Essentials",
        supportEmail:      "support@blueshell.com",
        supportPhone:      "+91 98765 43210",
        currency:          "INR",
        freeDeliveryAbove: 999,
        deliveryFee:       99,
        gstPercent:        5,
        announcement:      "Free delivery on orders above ₹999",
      },
    });
    console.log("✅ Store settings created");

    console.log("🎉 Database seeded successfully!");
    process.exit(0);
  } catch (err) {
    console.error("❌ Seed error:", err.message);
    process.exit(1);
  }
};

seedDB();
