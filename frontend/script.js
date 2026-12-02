
// const products = [
//   { id: 1,  name: "Aurora Smart Watch",         category: "Electronics", price: 4999, oldPrice: 6499, discount: 23, rating: 4.8, reviews: 214, image: "watch1", badge: "Best Seller" },
//   { id: 2,  name: "Pulse Fitness Band",         category: "Electronics", price: 1799, oldPrice: 2299, discount: 22, rating: 4.5, reviews: 132, image: "watch2", badge: "" },
//   { id: 3,  name: "Nimbus Wireless Earbuds",    category: "Electronics", price: 2999, oldPrice: 3999, discount: 25, rating: 4.7, reviews: 301, image: "earbuds", badge: "New" },
//   { id: 4,  name: "Voyager Bluetooth Speaker",  category: "Electronics", price: 3499, oldPrice: 4299, discount: 18, rating: 4.6, reviews: 98,  image: "speaker", badge: "" },
//   { id: 5,  name: "Classic Oxford Shirt",       category: "Men",         price: 1299, oldPrice: 1799, discount: 28, rating: 4.4, reviews: 76,  image: "menshirt", badge: "" },
//   { id: 6,  name: "Tailored Chino Trousers",    category: "Men",         price: 1599, oldPrice: 1999, discount: 20, rating: 4.3, reviews: 54,  image: "menchino", badge: "" },
//   { id: 7,  name: "Everyday Bomber Jacket",     category: "Men",         price: 2799, oldPrice: 3599, discount: 22, rating: 4.6, reviews: 121, image: "menjacket", badge: "Best Seller" },
//   { id: 8,  name: "Linen Wrap Dress",           category: "Women",       price: 2199, oldPrice: 2899, discount: 24, rating: 4.7, reviews: 189, image: "womendress", badge: "New" },
//   { id: 9,  name: "Silk Blend Blouse",          category: "Women",       price: 1699, oldPrice: 2199, discount: 23, rating: 4.5, reviews: 88,  image: "womenblouse", badge: "" },
//   { id: 10, name: "High-Rise Denim Jeans",      category: "Women",       price: 1899, oldPrice: 2399, discount: 21, rating: 4.4, reviews: 143, image: "womenjeans", badge: "" },
//   { id: 11, name: "Trailblazer Running Shoes",  category: "Shoes",       price: 3299, oldPrice: 4199, discount: 21, rating: 4.8, reviews: 267, image: "shoe1", badge: "Best Seller" },
//   { id: 12, name: "Urban Leather Sneakers",     category: "Shoes",       price: 3999, oldPrice: 4999, discount: 20, rating: 4.6, reviews: 156, image: "shoe2", badge: "" },
//   { id: 13, name: "Classic Canvas Sneakers",    category: "Shoes",       price: 1999, oldPrice: 2599, discount: 23, rating: 4.3, reviews: 92,  image: "shoe3", badge: "" },
//   { id: 14, name: "Everyday Leather Wallet",    category: "Accessories", price: 999,  oldPrice: 1399, discount: 29, rating: 4.5, reviews: 112, image: "wallet", badge: "" },
//   { id: 15, name: "Minimalist Sunglasses",      category: "Accessories", price: 1499, oldPrice: 1999, discount: 25, rating: 4.4, reviews: 87,  image: "sunglasses", badge: "New" },
//   { id: 16, name: "Structured Tote Bag",        category: "Accessories", price: 2499, oldPrice: 3199, discount: 22, rating: 4.6, reviews: 134, image: "totebag", badge: "" },
//   { id: 17, name: "Hydra Glow Face Serum",      category: "Beauty",      price: 899,  oldPrice: 1199, discount: 25, rating: 4.7, reviews: 245, image: "serum", badge: "Best Seller" },
//   { id: 18, name: "Botanical Body Lotion",      category: "Beauty",      price: 699,  oldPrice: 999,  discount: 30, rating: 4.5, reviews: 176, image: "lotion", badge: "" },
//   { id: 19, name: "Ceramic Pour-Over Set",      category: "Home",        price: 1899, oldPrice: 2399, discount: 21, rating: 4.6, reviews: 68,  image: "pourover", badge: "" },
//   { id: 20, name: "Woven Throw Blanket",        category: "Home",        price: 1599, oldPrice: 2099, discount: 24, rating: 4.5, reviews: 91,  image: "throw", badge: "New" },
//   { id: 21, name: "Performance Yoga Mat",       category: "Sports",      price: 1299, oldPrice: 1699, discount: 24, rating: 4.7, reviews: 203, image: "yogamat", badge: "" },
//   { id: 22, name: "Adjustable Dumbbell Set",    category: "Sports",      price: 4499, oldPrice: 5499, discount: 18, rating: 4.8, reviews: 158, image: "dumbbell", badge: "Best Seller" },
// ];

// const categoryMeta = [
//   { name: "Men",         icon: "shirt" },
//   { name: "Women",       icon: "dress" },
//   { name: "Shoes",       icon: "shoe" },
//   { name: "Accessories", icon: "bag" },
//   { name: "Beauty",      icon: "drop" },
//   { name: "Electronics", icon: "bolt" },
//   { name: "Home",        icon: "home" },
//   { name: "Sports",      icon: "dumbbell" },
// ];

// const testimonials = [
//   { name: "Ananya Rao",    rating: 5, text: "The quality feels genuinely premium and delivery was faster than I expected. BlueShell is now my default for everyday shopping.", verified: true },
//   { name: "Karthik Iyer",  rating: 5, text: "Easy returns made me trust the brand instantly. Ordered a jacket that didn't fit and the exchange was painless.", verified: true },
//   { name: "Meera Nair",    rating: 4, text: "Great range of products and the checkout experience is the smoothest I've used on any store this size.", verified: true },
// ];

// const COUPONS = {
//   BLUESHELL10: 0.10,
//   WELCOME20: 0.20,
//   SAVE500: 500, // flat amount
// };

// /* ---------------------------------------------------------
//    2. STATE
// --------------------------------------------------------- */
// const STORAGE = {
//   cart: "blueshell_cart",
//   wishlist: "blueshell_wishlist",
//   orders: "blueshell_orders",
//   user: "blueshell_user",
//   coupon: "blueshell_coupon",
// };

// let cart = loadJSON(STORAGE.cart, []);
// let wishlist = loadJSON(STORAGE.wishlist, []);
// let orders = loadJSON(STORAGE.orders, []);
// let appliedCoupon = loadJSON(STORAGE.coupon, null);

// let shopState = { category: "All", sort: "featured", search: "", view: "grid", page: 1, perPage: 8, price: 6000, rating: 0 };
// let newArrivalFilter = "All";
// let selectedDeliveryFee = 0;
// let selectedPaymentMethod = null;
// let currentOrder = null;

// function loadJSON(key, fallback) {
//   try {
//     const raw = localStorage.getItem(key);
//     return raw ? JSON.parse(raw) : fallback;
//   } catch (e) { return fallback; }
// }
// function saveJSON(key, value) {
//   try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
// }

// /* ---------------------------------------------------------
//    3. PRODUCT IMAGES — High-quality Unsplash photos, unique per product/category
// --------------------------------------------------------- */

// // Product images: each image key maps to a unique, high-quality Unsplash photo
// const PRODUCT_IMAGES = {
//   // Electronics
//   watch1:      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=85&fit=crop",
//   watch2:      "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=600&q=85&fit=crop",
//   earbuds:     "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&q=85&fit=crop",
//   speaker:     "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600&q=85&fit=crop",
//   // Men
//   menshirt:    "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=600&q=85&fit=crop",
//   menchino:    "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=600&q=85&fit=crop",
//   menjacket:   "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600&q=85&fit=crop",
//   // Women
//   womendress:  "https://images.unsplash.com/photo-1572804013427-4d7ca7268217?w=600&q=85&fit=crop",
//   womenblouse: "https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?w=600&q=85&fit=crop",
//   womenjeans:  "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=600&q=85&fit=crop",
//   // Shoes
//   shoe1:       "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=85&fit=crop",
//   shoe2:       "https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=600&q=85&fit=crop",
//   shoe3:       "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=600&q=85&fit=crop",
//   // Accessories
//   wallet:      "https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&q=85&fit=crop",
//   sunglasses:  "https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=600&q=85&fit=crop",
//   totebag:     "https://images.unsplash.com/photo-1614179924047-e1ab49a0a0cf?w=600&q=85&fit=crop",
//   // Beauty
//   serum:       "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600&q=85&fit=crop",
//   lotion:      "https://images.unsplash.com/photo-1601049676869-702ea24cfd58?w=600&q=85&fit=crop",
//   // Home
//   pourover:    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&q=85&fit=crop",
//   throw:       "https://images.unsplash.com/photo-1600369672770-985fd30004eb?w=600&q=85&fit=crop",
//   // Sports
//   yogamat:     "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600&q=85&fit=crop",
//   dumbbell:    "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&q=85&fit=crop",
// };

// // Category banner images — unique, vivid, high-quality
// const CATEGORY_IMAGES = {
//   Men:         "https://images.unsplash.com/photo-1516257984-b1b4d707412e?w=600&q=85&fit=crop",
//   Women:       "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=600&q=85&fit=crop",
//   Shoes:       "https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=600&q=85&fit=crop",
//   Accessories: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=600&q=85&fit=crop",
//   Beauty:      "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=600&q=85&fit=crop",
//   Electronics: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=600&q=85&fit=crop",
//   Home:        "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&q=85&fit=crop",
//   Sports:      "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600&q=85&fit=crop",
// };

// // Hero & banner images
// const HERO_IMAGE   = "https://images.unsplash.com/photo-1469334031218-e382a71b716b?w=900&q=90&fit=crop";
// const BANNER_IMAGE = "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1400&q=90&fit=crop";

// function productImage(key, w = 480, h = 480, category = null) {
//   // Return a real photo if available
//   if (PRODUCT_IMAGES[key]) return PRODUCT_IMAGES[key];
//   if (CATEGORY_IMAGES[key]) return CATEGORY_IMAGES[key];
//   // Fallback: use a category image if we can resolve it
//   const cat = category || (() => { const p = products.find((prod) => prod.image === key); return p ? p.category : null; })();
//   if (cat && CATEGORY_IMAGES[cat]) return CATEGORY_IMAGES[cat];
//   // Ultimate fallback: a neutral lifestyle photo
//   return `https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=${w}&q=85&fit=crop`;
// }

// /* ---------------------------------------------------------
//    4. UTIL
// --------------------------------------------------------- */
// function formatINR(n) {
//   return "₹" + Math.round(n).toLocaleString("en-IN");
// }
// function starString(rating) {
//   const full = Math.round(rating);
//   return "★".repeat(full) + "☆".repeat(5 - full);
// }
// function findProduct(id) {
//   return products.find((p) => p.id === Number(id));
// }
// function toast(message, type = "success") {
//   const container = document.getElementById("toast-container");
//   const colors = {
//     success: "bg-emerald-600",
//     error: "bg-red-600",
//     info: "bg-slate-800",
//   };
//   const el = document.createElement("div");
//   el.className = `${colors[type]} text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 animate-[fadeIn_.25s_ease]`;
//   el.innerHTML = `<span>${message}</span>`;
//   container.appendChild(el);
//   setTimeout(() => {
//     el.classList.add("opacity-0", "-translate-y-2");
//     el.style.transition = "all .3s ease";
//     setTimeout(() => el.remove(), 300);
//   }, 2400);
// }

// /* ---------------------------------------------------------
//    5. NAVIGATION / PAGE ROUTER
// --------------------------------------------------------- */
// function navigateTo(pageId, opts = {}) {
//   document.querySelectorAll(".page").forEach((p) => p.classList.add("hidden"));
//   const target = document.getElementById("page-" + pageId);
//   if (target) target.classList.remove("hidden");
//   window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
//   document.querySelectorAll("[data-nav]").forEach((a) => {
//     a.classList.toggle("text-blue-600", a.dataset.nav === pageId);
//     a.classList.toggle("text-slate-700", a.dataset.nav !== pageId);
//   });
//   closeMobileMenu();
//   if (pageId === "shop") renderShop();
//   if (pageId === "cart") renderCart();
//   if (pageId === "checkout") { renderCheckoutSummary(); }
//   if (pageId === "tracking") renderTracking();
//   if (pageId === "invoice") renderInvoice();
// }

// /* ---------------------------------------------------------
//    6. RENDER: PRODUCT CARD
// --------------------------------------------------------- */
// function productCardHTML(p) {
//   const inWishlist = wishlist.includes(p.id);
//   return `
//   <div class="product-card group relative bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition duration-300 overflow-hidden flex flex-col">
//     <div class="relative overflow-hidden aspect-square bg-slate-50 cursor-pointer" data-open-quickview="${p.id}">
//       <img src="${productImage(p.image)}" alt="${p.name}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
//       ${p.discount ? `<span class="absolute top-3 right-3 bg-blue-600 text-white text-xs font-semibold px-2 py-1 rounded-full">-${p.discount}%</span>` : ""}
//       ${p.badge ? `<span class="absolute top-3 left-3 bg-amber-500 text-white text-[11px] font-semibold px-2 py-1 rounded-full">${p.badge}</span>` : ""}
//       <button data-toggle-wishlist="${p.id}" aria-label="Toggle wishlist" class="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow hover:scale-110 transition ${inWishlist ? "text-blue-600" : "text-slate-500"}">
//         <svg viewBox="0 0 24 24" width="18" height="18" fill="${inWishlist ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-7.5-4.6-10-9.1C.6 8.3 2.4 4.5 6 4c2.1-.3 3.9.8 6 3.1C14.1 4.8 15.9 3.7 18 4c3.6.5 5.4 4.3 4 7.9C19.5 16.4 12 21 12 21z"/></svg>
//       </button>
//       <div class="absolute inset-x-3 bottom-3 opacity-0 group-hover:opacity-100 transition translate-y-2 group-hover:translate-y-0">
//         <button data-open-quickview="${p.id}" class="w-full bg-white/95 text-slate-900 text-xs font-semibold py-2 rounded-lg shadow hover:bg-white">Quick View</button>
//       </div>
//     </div>
//     <div class="p-4 flex flex-col gap-1 flex-1">
//       <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${p.category}</p>
//       <h3 class="text-sm font-semibold text-slate-900 leading-snug">${p.name}</h3>
//       <div class="flex items-center gap-1 text-amber-500 text-xs">
//         <span>${starString(p.rating)}</span>
//         <span class="text-slate-400">(${p.reviews})</span>
//       </div>
//       <div class="mt-1 flex items-baseline gap-2">
//         <span class="text-base font-bold text-slate-900">${formatINR(p.price)}</span>
//         ${p.oldPrice ? `<span class="text-xs text-slate-400 line-through">${formatINR(p.oldPrice)}</span>` : ""}
//       </div>
//       <button data-add-cart="${p.id}" class="mt-3 w-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold py-2.5 rounded-lg transition">Add to Cart</button>
//     </div>
//   </div>`;
// }

// function productListRowHTML(p) {
//   const inWishlist = wishlist.includes(p.id);
//   return `
//   <div class="flex gap-4 bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition p-4">
//     <div class="relative w-32 h-32 shrink-0 rounded-xl overflow-hidden bg-slate-50 cursor-pointer" data-open-quickview="${p.id}">
//       <img src="${productImage(p.image)}" class="w-full h-full object-cover" alt="${p.name}"/>
//       ${p.discount ? `<span class="absolute top-2 right-2 bg-blue-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">-${p.discount}%</span>` : ""}
//     </div>
//     <div class="flex-1 flex flex-col justify-center gap-1">
//       <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${p.category}</p>
//       <h3 class="text-sm font-semibold text-slate-900">${p.name}</h3>
//       <div class="flex items-center gap-1 text-amber-500 text-xs"><span>${starString(p.rating)}</span><span class="text-slate-400">(${p.reviews})</span></div>
//       <div class="flex items-baseline gap-2">
//         <span class="text-base font-bold text-slate-900">${formatINR(p.price)}</span>
//         ${p.oldPrice ? `<span class="text-xs text-slate-400 line-through">${formatINR(p.oldPrice)}</span>` : ""}
//       </div>
//     </div>
//     <div class="flex flex-col gap-2 justify-center">
//       <button data-add-cart="${p.id}" class="bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold px-4 py-2 rounded-lg transition">Add to Cart</button>
//       <button data-toggle-wishlist="${p.id}" class="text-xs font-semibold px-4 py-2 rounded-lg border ${inWishlist ? "border-blue-600 text-blue-600" : "border-slate-300 text-slate-600"}">Wishlist</button>
//     </div>
//   </div>`;
// }

// /* ---------------------------------------------------------
//    7. HOME SECTIONS
// --------------------------------------------------------- */
// function renderCategories() {
//   const wrap = document.getElementById("category-grid");
//   wrap.innerHTML = categoryMeta.map((c) => {
//     const count = products.filter((p) => p.category === c.name).length;
//     return `
//     <button data-goto-category="${c.name}" class="group relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-xl transition duration-300 text-left">
//       <div class="aspect-[4/3] overflow-hidden">
//         <img src="${productImage(c.name)}" class="w-full h-full object-cover transition duration-300 group-hover:scale-105 group-hover:-translate-y-1" alt="${c.name}"/>
//       </div>
//       <div class="p-3 flex items-center justify-between">
//         <div>
//           <p class="font-semibold text-sm text-slate-900">${c.name}</p>
//           <p class="text-xs text-slate-500">${count} products</p>
//         </div>
//         <span class="text-blue-600 group-hover:translate-x-1 transition">→</span>
//       </div>
//     </button>`;
//   }).join("");
// }

// function renderFeatured() {
//   const wrap = document.getElementById("featured-grid");
//   const list = products.slice(0, 8);
//   wrap.innerHTML = list.map(productCardHTML).join("");
// }

// function renderNewArrivals() {
//   const wrap = document.getElementById("newarrivals-grid");
//   let list = products.slice().reverse();
//   if (newArrivalFilter !== "All") list = list.filter((p) => p.category === newArrivalFilter);
//   wrap.innerHTML = list.slice(0, 8).map(productCardHTML).join("");
// }

// function renderBestSellers() {
//   const wrap = document.getElementById("bestsellers-grid");
//   const list = products.slice().sort((a, b) => (b.rating * b.reviews) - (a.rating * a.reviews)).slice(0, 4);
//   wrap.innerHTML = list.map(productCardHTML).join("");
// }

// function renderTestimonials() {
//   const wrap = document.getElementById("testimonials-grid");
//   wrap.innerHTML = testimonials.map((t) => `
//     <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col gap-3">
//       <div class="flex items-center gap-3">
//         <div class="w-11 h-11 rounded-full bg-blue-100 text-blue-700 font-semibold flex items-center justify-center">${t.name.split(" ").map(n=>n[0]).join("")}</div>
//         <div>
//           <p class="font-semibold text-sm text-slate-900">${t.name}</p>
//           ${t.verified ? `<p class="text-[11px] text-emerald-600 font-medium">✓ Verified Purchase</p>` : ""}
//         </div>
//       </div>
//       <div class="text-amber-500 text-sm">${starString(t.rating)}</div>
//       <p class="text-sm text-slate-600 leading-relaxed">${t.text}</p>
//     </div>`).join("");
// }

// /* ---------------------------------------------------------
//    8. FLASH SALE COUNTDOWN
// --------------------------------------------------------- */
// function initFlashSale() {
//   let remaining = 2 * 86400 + 15 * 3600 + 42 * 60 + 18; // 02:15:42:18
//   const el = document.getElementById("flash-countdown");
//   function tick() {
//     if (remaining <= 0) {
//       el.innerHTML = `<span class="text-lg font-bold text-white">Sale Ended</span>`;
//       clearInterval(timer);
//       return;
//     }
//     remaining--;
//     const d = Math.floor(remaining / 86400);
//     const h = Math.floor((remaining % 86400) / 3600);
//     const m = Math.floor((remaining % 3600) / 60);
//     const s = remaining % 60;
//     const seg = (val, label) => `
//       <div class="bg-white/10 rounded-xl px-4 py-3 text-center min-w-[70px]">
//         <p class="text-xl font-bold text-white tabular-nums">${String(val).padStart(2, "0")}</p>
//         <p class="text-[10px] uppercase tracking-wide text-blue-100">${label}</p>
//       </div>`;
//     el.innerHTML = seg(d, "Days") + seg(h, "Hours") + seg(m, "Minutes") + seg(s, "Seconds");
//   }
//   tick();
//   const timer = setInterval(tick, 1000);
// }

// function renderFlashProducts() {
//   const wrap = document.getElementById("flash-grid");
//   const list = products.filter((p) => p.discount >= 22).slice(0, 4);
//   wrap.innerHTML = list.map(productCardHTML).join("");
// }

// /* ---------------------------------------------------------
//    9. SHOP PAGE
// --------------------------------------------------------- */
// function renderShopFilters() {
//   const wrap = document.getElementById("shop-category-filters");
//   const all = ["All", ...categoryMeta.map((c) => c.name)];
//   wrap.innerHTML = all.map((c) => `
//     <label class="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
//       <input type="radio" name="shop-cat" value="${c}" ${shopState.category === c ? "checked" : ""} class="accent-blue-600" data-shop-category />
//       ${c}
//     </label>`).join("");
// }

// function getFilteredProducts() {
//   let list = products.slice();
//   if (shopState.category !== "All") list = list.filter((p) => p.category === shopState.category);
//   if (shopState.rating > 0) list = list.filter((p) => p.rating >= shopState.rating);
//   list = list.filter((p) => p.price <= shopState.price);
//   if (shopState.search.trim()) {
//     const q = shopState.search.trim().toLowerCase();
//     list = list.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
//   }
//   switch (shopState.sort) {
//     case "price-low": list.sort((a, b) => a.price - b.price); break;
//     case "price-high": list.sort((a, b) => b.price - a.price); break;
//     case "newest": list.sort((a, b) => b.id - a.id); break;
//     case "rating": list.sort((a, b) => b.rating - a.rating); break;
//     default: break; // featured = original order
//   }
//   return list;
// }

// function renderShop() {
//   renderShopFilters();
//   const list = getFilteredProducts();
//   const countEl = document.getElementById("shop-product-count");
//   countEl.textContent = `${list.length} products`;

//   const totalPages = Math.max(1, Math.ceil(list.length / shopState.perPage));
//   if (shopState.page > totalPages) shopState.page = totalPages;
//   const start = (shopState.page - 1) * shopState.perPage;
//   const pageItems = list.slice(start, start + shopState.perPage);

//   const grid = document.getElementById("shop-product-grid");
//   if (pageItems.length === 0) {
//     grid.className = "";
//     grid.innerHTML = emptyStateHTML("No products found.", "Try another search or clear your filters.", "clear-filters");
//   } else if (shopState.view === "grid") {
//     grid.className = "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5";
//     grid.innerHTML = pageItems.map(productCardHTML).join("");
//   } else {
//     grid.className = "flex flex-col gap-4";
//     grid.innerHTML = pageItems.map(productListRowHTML).join("");
//   }

//   renderPagination(totalPages);
// }

// function renderPagination(totalPages) {
//   const wrap = document.getElementById("shop-pagination");
//   if (totalPages <= 1) { wrap.innerHTML = ""; return; }
//   let html = "";
//   for (let i = 1; i <= totalPages; i++) {
//     html += `<button data-shop-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${shopState.page === i ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-blue-400"}">${i}</button>`;
//   }
//   wrap.innerHTML = html;
// }

// function emptyStateHTML(title, sub, action) {
//   return `
//   <div class="col-span-full flex flex-col items-center justify-center text-center py-20 gap-3">
//     <div class="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center text-blue-500 text-2xl">✕</div>
//     <p class="font-semibold text-slate-900">${title}</p>
//     <p class="text-sm text-slate-500">${sub}</p>
//     ${action ? `<button data-action="${action}" class="mt-2 text-sm font-semibold text-blue-600 hover:underline">Clear filters</button>` : ""}
//   </div>`;
// }

// /* ---------------------------------------------------------
//    10. SEARCH
// --------------------------------------------------------- */
// function handleSearchInput(value) {
//   const box = document.getElementById("search-suggestions");
//   if (!value.trim()) { box.classList.add("hidden"); box.innerHTML = ""; return; }
//   const q = value.trim().toLowerCase();
//   const matches = products.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)).slice(0, 6);
//   if (matches.length === 0) {
//     box.innerHTML = `<div class="px-4 py-3 text-sm text-slate-500">No products found. Try another search.</div>`;
//   } else {
//     box.innerHTML = matches.map((p) => `
//       <button data-search-select="${p.id}" class="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50 text-left">
//         <img src="${productImage(p.image)}" class="w-9 h-9 rounded-md object-cover" alt=""/>
//         <div>
//           <p class="text-sm font-medium text-slate-900">${p.name}</p>
//           <p class="text-xs text-slate-400">${p.category} · ${formatINR(p.price)}</p>
//         </div>
//       </button>`).join("");
//   }
//   box.classList.remove("hidden");
// }

// /* ---------------------------------------------------------
//    11. QUICK VIEW MODAL
// --------------------------------------------------------- */
// let quickViewQty = 1;
// function openProductModal(id) {
//   const p = findProduct(id);
//   if (!p) return;
//   quickViewQty = 1;
//   const modal = document.getElementById("quickview-modal");
//   const inWishlist = wishlist.includes(p.id);
//   document.getElementById("quickview-body").innerHTML = `
//     <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
//       <div class="rounded-2xl overflow-hidden bg-slate-50 aspect-square">
//         <img src="${productImage(p.image, 700, 700)}" class="w-full h-full object-cover" alt="${p.name}"/>
//       </div>
//       <div class="flex flex-col gap-3">
//         <p class="text-xs uppercase tracking-wide text-blue-600 font-semibold">${p.category}</p>
//         <h2 class="text-2xl font-bold text-slate-900">${p.name}</h2>
//         <div class="flex items-center gap-2 text-amber-500 text-sm"><span>${starString(p.rating)}</span><span class="text-slate-400">${p.rating} (${p.reviews} reviews)</span></div>
//         <div class="flex items-baseline gap-3">
//           <span class="text-2xl font-bold text-slate-900">${formatINR(p.price)}</span>
//           ${p.oldPrice ? `<span class="text-sm text-slate-400 line-through">${formatINR(p.oldPrice)}</span><span class="text-sm font-semibold text-emerald-600">-${p.discount}%</span>` : ""}
//         </div>
//         <p class="text-sm text-slate-600 leading-relaxed">Crafted for everyday premium living, ${p.name} pairs quality materials with a considered finish. Part of the BlueShell ${p.category} collection.</p>
//         <div class="flex items-center gap-3 mt-2">
//           <span class="text-sm font-medium text-slate-700">Quantity</span>
//           <div class="flex items-center border border-slate-300 rounded-lg overflow-hidden">
//             <button id="qv-dec" class="px-3 py-1.5 hover:bg-slate-100">−</button>
//             <span id="qv-qty" class="px-4 py-1.5 text-sm font-semibold">1</span>
//             <button id="qv-inc" class="px-3 py-1.5 hover:bg-slate-100">+</button>
//           </div>
//         </div>
//         <div class="flex gap-3 mt-3">
//           <button id="qv-add-cart" class="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition">Add to Cart</button>
//           <button id="qv-wishlist" class="w-12 h-12 rounded-xl border border-slate-300 flex items-center justify-center ${inWishlist ? "text-blue-600 border-blue-400" : "text-slate-500"}">
//             <svg viewBox="0 0 24 24" width="20" height="20" fill="${inWishlist ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-7.5-4.6-10-9.1C.6 8.3 2.4 4.5 6 4c2.1-.3 3.9.8 6 3.1C14.1 4.8 15.9 3.7 18 4c3.6.5 5.4 4.3 4 7.9C19.5 16.4 12 21 12 21z"/></svg>
//           </button>
//         </div>
//       </div>
//     </div>`;
//   modal.classList.remove("hidden");
//   document.body.classList.add("overflow-hidden");
//   document.getElementById("qv-inc").onclick = () => { quickViewQty++; document.getElementById("qv-qty").textContent = quickViewQty; };
//   document.getElementById("qv-dec").onclick = () => { quickViewQty = Math.max(1, quickViewQty - 1); document.getElementById("qv-qty").textContent = quickViewQty; };
//   document.getElementById("qv-add-cart").onclick = () => { addToCart(p.id, quickViewQty); closeProductModal(); };
//   document.getElementById("qv-wishlist").onclick = () => { toggleWishlist(p.id); openProductModal(p.id); };
// }
// function closeProductModal() {
//   document.getElementById("quickview-modal").classList.add("hidden");
//   document.body.classList.remove("overflow-hidden");
// }

// /* ---------------------------------------------------------
//    12. CART
// --------------------------------------------------------- */
// function addToCart(id, qty = 1) {
//   const existing = cart.find((c) => c.id === id);
//   if (existing) existing.qty += qty;
//   else cart.push({ id, qty });
//   saveJSON(STORAGE.cart, cart);
//   updateCartCount();
//   toast("Added to cart");
//   if (!document.getElementById("page-cart").classList.contains("hidden")) renderCart();
// }
// function removeFromCart(id) {
//   cart = cart.filter((c) => c.id !== id);
//   saveJSON(STORAGE.cart, cart);
//   updateCartCount();
//   renderCart();
//   toast("Removed from cart", "info");
// }
// function increaseQuantity(id) {
//   const item = cart.find((c) => c.id === id);
//   if (item) item.qty++;
//   saveJSON(STORAGE.cart, cart);
//   updateCartCount();
//   renderCart();
// }
// function decreaseQuantity(id) {
//   const item = cart.find((c) => c.id === id);
//   if (item) item.qty = Math.max(1, item.qty - 1);
//   saveJSON(STORAGE.cart, cart);
//   updateCartCount();
//   renderCart();
// }
// function calculateSubtotal() {
//   return cart.reduce((sum, c) => {
//     const p = findProduct(c.id);
//     return p ? sum + p.price * c.qty : sum;
//   }, 0);
// }
// function calculateDiscount(subtotal) {
//   if (!appliedCoupon) return 0;
//   const rule = COUPONS[appliedCoupon];
//   if (!rule) return 0;
//   return rule < 1 ? subtotal * rule : Math.min(rule, subtotal);
// }
// function calculateShipping(subtotal) {
//   if (subtotal === 0) return 0;
//   if (selectedDeliveryFee) return selectedDeliveryFee;
//   return subtotal >= 999 ? 0 : 99;
// }
// function calculateCODFee() {
//   return selectedPaymentMethod === "cod" ? 40 : 0;
// }
// function calculateTotal() {
//   const subtotal = calculateSubtotal();
//   const discount = calculateDiscount(subtotal);
//   const shipping = calculateShipping(subtotal);
//   const cod = calculateCODFee();
//   return { subtotal, discount, shipping, cod, total: Math.max(0, subtotal - discount + shipping + cod) };
// }

// function renderCart() {
//   const wrap = document.getElementById("cart-items");
//   if (cart.length === 0) {
//     wrap.innerHTML = emptyStateHTML("Your cart is empty.", "Looks like you haven't added anything yet.", null) +
//       `<div class="text-center -mt-6"><button data-nav-to="home" class="text-sm font-semibold text-blue-600 hover:underline">Continue Shopping</button></div>`;
//     document.getElementById("cart-summary-panel").classList.add("opacity-50", "pointer-events-none");
//   } else {
//     document.getElementById("cart-summary-panel").classList.remove("opacity-50", "pointer-events-none");
//     wrap.innerHTML = cart.map((c) => {
//       const p = findProduct(c.id);
//       if (!p) return "";
//       return `
//       <div class="flex gap-4 bg-white rounded-2xl border border-slate-200 p-4">
//         <img src="${productImage(p.image)}" class="w-24 h-24 rounded-xl object-cover" alt="${p.name}"/>
//         <div class="flex-1 flex flex-col justify-between">
//           <div>
//             <p class="text-xs text-blue-600 font-semibold uppercase">${p.category}</p>
//             <p class="font-semibold text-slate-900 text-sm">${p.name}</p>
//             <p class="text-sm text-slate-500">${formatINR(p.price)} each</p>
//           </div>
//           <div class="flex items-center justify-between mt-2">
//             <div class="flex items-center border border-slate-300 rounded-lg overflow-hidden">
//               <button data-decrease="${p.id}" class="px-3 py-1 hover:bg-slate-100">−</button>
//               <span class="px-4 py-1 text-sm font-semibold">${c.qty}</span>
//               <button data-increase="${p.id}" class="px-3 py-1 hover:bg-slate-100">+</button>
//             </div>
//             <button data-remove-cart="${p.id}" class="text-xs font-semibold text-red-500 hover:underline">Remove</button>
//           </div>
//         </div>
//         <div class="text-right font-bold text-slate-900">${formatINR(p.price * c.qty)}</div>
//       </div>`;
//     }).join("");
//   }
//   renderCartSummary();
// }

// function renderCartSummary() {
//   const { subtotal, discount, shipping, cod, total } = calculateTotal();
//   const html = `
//       <div class="flex justify-between text-sm text-slate-600"><span>Subtotal</span><span>${formatINR(subtotal)}</span></div>
//       ${discount > 0 ? `<div class="flex justify-between text-sm text-emerald-600"><span>Discount ${appliedCoupon ? "(" + appliedCoupon + ")" : ""}</span><span>-${formatINR(discount)}</span></div>` : ""}
//       <div class="flex justify-between text-sm text-slate-600"><span>Shipping</span><span>${shipping === 0 ? "FREE" : formatINR(shipping)}</span></div>
//       ${cod > 0 ? `<div class="flex justify-between text-sm text-slate-600"><span>COD Fee</span><span>${formatINR(cod)}</span></div>` : ""}
//       <div class="border-t border-slate-200 pt-3 flex justify-between font-bold text-slate-900 text-base"><span>Total</span><span>${formatINR(total)}</span></div>
//     `;
//   document.querySelectorAll(".cart-summary-values").forEach((el) => (el.innerHTML = html));
//   document.querySelectorAll(".cart-total-badge").forEach((el) => (el.textContent = formatINR(total)));
//   document.querySelectorAll(".checkout-pay-amount").forEach((el) => (el.textContent = formatINR(total)));
// }

// function applyCoupon() {
//   const input = document.getElementById("coupon-input");
//   const code = input.value.trim().toUpperCase();
//   const msgEl = document.getElementById("coupon-message");
//   if (!code) { msgEl.innerHTML = alertHTML("Please enter a coupon code.", "error"); return; }
//   if (!COUPONS[code]) { msgEl.innerHTML = alertHTML("Invalid coupon code.", "error"); return; }
//   appliedCoupon = code;
//   saveJSON(STORAGE.coupon, appliedCoupon);
//   msgEl.innerHTML = alertHTML(`Coupon "${code}" applied successfully!`, "success");
//   renderCartSummary();
//   toast("Coupon applied");
// }
// function alertHTML(text, type) {
//   const styles = { success: "bg-emerald-50 text-emerald-700 border-emerald-200", error: "bg-red-50 text-red-600 border-red-200" };
//   return `<div class="text-xs font-medium border ${styles[type]} rounded-lg px-3 py-2 mt-2">${text}</div>`;
// }

// function updateCartCount() {
//   const count = cart.reduce((sum, c) => sum + c.qty, 0);
//   document.querySelectorAll(".cart-count").forEach((el) => {
//     el.textContent = count;
//     el.classList.toggle("hidden", count === 0);
//   });
// }

// /* ---------------------------------------------------------
//    13. WISHLIST
// --------------------------------------------------------- */
// function toggleWishlist(id) {
//   if (wishlist.includes(id)) removeFromWishlist(id);
//   else addToWishlist(id);
// }
// function addToWishlist(id) {
//   if (!wishlist.includes(id)) wishlist.push(id);
//   saveJSON(STORAGE.wishlist, wishlist);
//   updateWishlistCount();
//   toast("Added to wishlist");
//   refreshVisibleGrids();
// }
// function removeFromWishlist(id) {
//   wishlist = wishlist.filter((w) => w !== id);
//   saveJSON(STORAGE.wishlist, wishlist);
//   updateWishlistCount();
//   toast("Removed from wishlist", "info");
//   refreshVisibleGrids();
//   if (!document.getElementById("page-wishlist").classList.contains("hidden")) renderWishlist();
// }
// function updateWishlistCount() {
//   document.querySelectorAll(".wishlist-count").forEach((el) => {
//     el.textContent = wishlist.length;
//     el.classList.toggle("hidden", wishlist.length === 0);
//   });
// }
// function renderWishlist() {
//   const wrap = document.getElementById("wishlist-items");
//   const items = wishlist.map(findProduct).filter(Boolean);
//   if (items.length === 0) {
//     wrap.className = "";
//     wrap.innerHTML = emptyStateHTML("Your wishlist is empty.", "Start adding products you love.", null) +
//       `<div class="text-center -mt-6"><button data-nav-to="home" class="text-sm font-semibold text-blue-600 hover:underline">Explore Products</button></div>`;
//   } else {
//     wrap.className = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5";
//     wrap.innerHTML = items.map(productCardHTML).join("");
//   }
// }
// function refreshVisibleGrids() {
//   if (!document.getElementById("page-home").classList.contains("hidden")) {
//     renderFeatured(); renderNewArrivals(); renderBestSellers(); renderFlashProducts();
//   }
//   if (!document.getElementById("page-shop").classList.contains("hidden")) renderShop();
// }

// /* ---------------------------------------------------------
//    14. NEWSLETTER
// --------------------------------------------------------- */
// function handleNewsletterSubmit(email) {
//   const msgEl = document.getElementById("newsletter-message");
//   if (!email.trim()) { msgEl.innerHTML = alertHTML("Please enter your email address.", "error"); return; }
//   const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
//   if (!re.test(email)) { msgEl.innerHTML = alertHTML("Please enter a valid email address.", "error"); return; }
//   msgEl.innerHTML = alertHTML("You're subscribed! Watch your inbox for BlueShell drops.", "success");
//   document.getElementById("newsletter-email").value = "";
// }

// /* ---------------------------------------------------------
//    15. CHECKOUT
// --------------------------------------------------------- */
// let checkoutStep = 1; // 1 info, 2 address handled together, 3 delivery, 4 payment
// function renderCheckoutSummary() {
//   renderCartSummary();
//   const wrap = document.getElementById("checkout-items-mini");
//   wrap.innerHTML = cart.map((c) => {
//     const p = findProduct(c.id);
//     if (!p) return "";
//     return `<div class="flex justify-between text-sm py-1.5 border-b border-slate-100 last:border-0">
//       <span class="text-slate-600">${p.name} <span class="text-slate-400">×${c.qty}</span></span>
//       <span class="font-medium text-slate-900">${formatINR(p.price * c.qty)}</span>
//     </div>`;
//   }).join("");
// }

// function selectDelivery(type) {
//   selectedDeliveryFee = type === "express" ? 99 : 0;
//   document.querySelectorAll("[data-delivery-option]").forEach((el) => {
//     const active = el.dataset.deliveryOption === type;
//     el.classList.toggle("border-blue-600", active);
//     el.classList.toggle("bg-blue-50", active);
//     el.querySelector(".radio-dot").classList.toggle("bg-blue-600", active);
//   });
//   renderCartSummary();
// }

// function validateCheckout() {
//   const fields = ["fullname", "email", "phone", "address", "city", "state", "country", "pincode"];
//   let valid = true;
//   fields.forEach((f) => {
//     const el = document.getElementById("ck-" + f);
//     if (!el) return;
//     const empty = !el.value.trim();
//     el.classList.toggle("border-red-400", empty);
//     if (empty) valid = false;
//   });
//   const emailEl = document.getElementById("ck-email");
//   if (emailEl.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailEl.value)) {
//     emailEl.classList.add("border-red-400");
//     valid = false;
//   }
//   if (!valid) toast("Please fill in all required fields.", "error");
//   return valid;
// }

// function selectPaymentMethod(method) {
//   selectedPaymentMethod = method;
//   document.querySelectorAll("[data-payment-option]").forEach((el) => {
//     const active = el.dataset.paymentOption === method;
//     el.classList.toggle("border-blue-600", active);
//     el.classList.toggle("bg-blue-50", active);
//     el.querySelector(".payment-check")?.classList.toggle("opacity-100", active);
//   });
//   document.querySelectorAll("[data-payment-panel]").forEach((el) => {
//     el.classList.toggle("hidden", el.dataset.paymentPanel !== method);
//   });
//   renderCartSummary();
// }

// function verifyUPI() {
//   const input = document.getElementById("upi-id");
//   const msg = document.getElementById("upi-verify-message");
//   const re = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;
//   if (re.test(input.value.trim())) {
//     msg.innerHTML = `<span class="text-emerald-600 font-medium text-sm">✓ UPI ID verified</span>`;
//     input.dataset.verified = "true";
//   } else {
//     msg.innerHTML = `<span class="text-red-500 font-medium text-sm">✕ Invalid UPI ID</span>`;
//     input.dataset.verified = "false";
//   }
// }

// function validatePaymentMethod() {
//   if (!selectedPaymentMethod) { toast("Please select a payment method.", "error"); return false; }
//   if (selectedPaymentMethod === "upi") {
//     const input = document.getElementById("upi-id");
//     if (input.dataset.verified !== "true") { toast("Please verify your UPI ID first.", "error"); return false; }
//   }
//   if (selectedPaymentMethod === "card") {
//     const num = document.getElementById("card-number").value.replace(/\s/g, "");
//     const exp = document.getElementById("card-expiry").value;
//     const cvv = document.getElementById("card-cvv").value;
//     const name = document.getElementById("card-name").value;
//     if (num.length !== 16 || !/^\d{2}\/\d{2}$/.test(exp) || cvv.length < 3 || !name.trim()) {
//       toast("Please complete valid card details.", "error");
//       return false;
//     }
//   }
//   if (selectedPaymentMethod === "netbanking" && !document.querySelector("[data-bank-option].border-blue-600")) {
//     toast("Please select a bank.", "error");
//     return false;
//   }
//   if (selectedPaymentMethod === "wallet" && !document.querySelector("[data-wallet-option].border-blue-600")) {
//     toast("Please select a wallet.", "error");
//     return false;
//   }
//   return true;
// }

// function processPayment() {
//   if (!validateCheckout()) { navigateTo("checkout"); return; }
//   if (!validatePaymentMethod()) return;

//   const modal = document.getElementById("processing-modal");
//   modal.classList.remove("hidden");

//   setTimeout(() => {
//     modal.classList.add("hidden");
//     // Simulate ~88% success rate, but COD always succeeds
//     const success = selectedPaymentMethod === "cod" || Math.random() > 0.12;
//     if (success) showPaymentSuccess(); else showPaymentFailed();
//   }, 2200);
// }

// function generateOrderId() {
//   const today = new Date();
//   const y = today.getFullYear();
//   const m = String(today.getMonth() + 1).padStart(2, "0");
//   const d = String(today.getDate()).padStart(2, "0");
//   const rand = String(Math.floor(Math.random() * 900) + 100);
//   return `BS${y}${m}${d}${rand}`;
// }

// function saveOrder(status) {
//   const { subtotal, discount, shipping, cod, total } = calculateTotal();
//   const order = {
//     orderId: generateOrderId(),
//     products: cart.map((c) => ({ id: c.id, qty: c.qty, name: findProduct(c.id)?.name, price: findProduct(c.id)?.price })),
//     customer: {
//       name: document.getElementById("ck-fullname").value,
//       email: document.getElementById("ck-email").value,
//       phone: document.getElementById("ck-phone").value,
//       address: document.getElementById("ck-address").value,
//       city: document.getElementById("ck-city").value,
//       state: document.getElementById("ck-state").value,
//       country: document.getElementById("ck-country").value,
//       pincode: document.getElementById("ck-pincode").value,
//     },
//     subtotal, discount, shipping, cod, totalAmount: total,
//     paymentMethod: selectedPaymentMethod,
//     paymentStatus: status,
//     orderStatus: status === "SUCCESS" ? "CONFIRMED" : "FAILED",
//     createdAt: new Date().toISOString(),
//   };
//   orders.unshift(order);
//   saveJSON(STORAGE.orders, orders);
//   return order;
// }

// function showPaymentSuccess() {
//   currentOrder = saveOrder("SUCCESS");
//   document.getElementById("success-order-id").textContent = "#" + currentOrder.orderId;
//   document.getElementById("success-amount").textContent = formatINR(currentOrder.totalAmount);
//   const delivery = new Date();
//   delivery.setDate(delivery.getDate() + 4);
//   document.getElementById("success-delivery").textContent = delivery.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
//   cart = [];
//   appliedCoupon = null;
//   saveJSON(STORAGE.cart, cart);
//   saveJSON(STORAGE.coupon, null);
//   updateCartCount();
//   navigateTo("success");
// }
// function showPaymentFailed() {
//   navigateTo("failed");
// }

// /* ---------------------------------------------------------
//    16. ORDER TRACKING
// --------------------------------------------------------- */
// function renderTracking() {
//   const order = currentOrder || orders[0];
//   const wrap = document.getElementById("tracking-content");
//   if (!order) {
//     wrap.innerHTML = emptyStateHTML("No orders yet.", "Place an order to track it here.", null);
//     return;
//   }
//   const stages = ["Order Confirmed", "Processing", "Packed", "Shipped", "Out for Delivery", "Delivered"];
//   const currentIndex = 1; // demo: order just confirmed -> processing
//   wrap.innerHTML = `
//     <div class="bg-white rounded-2xl border border-slate-200 p-6 mb-6">
//       <p class="text-sm text-slate-500">Order ID</p>
//       <p class="text-lg font-bold text-slate-900">#${order.orderId}</p>
//     </div>
//     <div class="bg-white rounded-2xl border border-slate-200 p-8">
//       <div class="flex items-center justify-between relative">
//         <div class="absolute top-4 left-0 right-0 h-1 bg-slate-100"></div>
//         <div class="absolute top-4 left-0 h-1 bg-blue-600" style="width:${(currentIndex / (stages.length - 1)) * 100}%"></div>
//         ${stages.map((s, i) => `
//           <div class="relative z-10 flex flex-col items-center gap-2 flex-1">
//             <div class="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${i <= currentIndex ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-500"}">${i <= currentIndex ? "✓" : i + 1}</div>
//             <p class="text-[11px] text-center font-medium ${i <= currentIndex ? "text-slate-900" : "text-slate-400"} max-w-[70px]">${s}</p>
//           </div>`).join("")}
//       </div>
//     </div>`;
// }

// /* ---------------------------------------------------------
//    17. INVOICE
// --------------------------------------------------------- */
// function renderInvoice() {
//   const order = currentOrder || orders[0];
//   const wrap = document.getElementById("invoice-content");
//   if (!order) {
//     wrap.innerHTML = emptyStateHTML("No orders yet.", "Your invoice will appear here after checkout.", null);
//     return;
//   }
//   wrap.innerHTML = `
//     <div class="flex justify-between items-start mb-8">
//       <div>
//         <p class="text-2xl font-extrabold text-blue-600">BlueShell</p>
//         <p class="text-xs text-slate-500 mt-1">www.blueshell.example · support@blueshell.example</p>
//       </div>
//       <div class="text-right">
//         <p class="text-sm font-semibold text-slate-900">Invoice</p>
//         <p class="text-xs text-slate-500">Order #${order.orderId}</p>
//         <p class="text-xs text-slate-500">${new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}</p>
//       </div>
//     </div>
//     <div class="grid grid-cols-2 gap-6 mb-8 text-sm">
//       <div>
//         <p class="text-xs uppercase text-slate-400 font-semibold mb-1">Billed To</p>
//         <p class="font-medium text-slate-900">${order.customer.name}</p>
//         <p class="text-slate-500">${order.customer.address}, ${order.customer.city}</p>
//         <p class="text-slate-500">${order.customer.state}, ${order.customer.country} - ${order.customer.pincode}</p>
//         <p class="text-slate-500">${order.customer.email} · ${order.customer.phone}</p>
//       </div>
//       <div class="text-right">
//         <p class="text-xs uppercase text-slate-400 font-semibold mb-1">Payment</p>
//         <p class="font-medium text-slate-900 capitalize">${order.paymentMethod}</p>
//         <p class="text-emerald-600 font-medium">${order.paymentStatus}</p>
//       </div>
//     </div>
//     <table class="w-full text-sm mb-6">
//       <thead><tr class="border-b border-slate-200 text-slate-500 text-xs uppercase">
//         <th class="text-left py-2">Product</th><th class="text-center py-2">Qty</th><th class="text-right py-2">Price</th><th class="text-right py-2">Total</th>
//       </tr></thead>
//       <tbody>
//         ${order.products.map((p) => `<tr class="border-b border-slate-100">
//           <td class="py-2 text-slate-800">${p.name}</td>
//           <td class="py-2 text-center text-slate-600">${p.qty}</td>
//           <td class="py-2 text-right text-slate-600">${formatINR(p.price)}</td>
//           <td class="py-2 text-right font-medium text-slate-900">${formatINR(p.price * p.qty)}</td>
//         </tr>`).join("")}
//       </tbody>
//     </table>
//     <div class="flex justify-end">
//       <div class="w-64 space-y-1.5 text-sm">
//         <div class="flex justify-between text-slate-600"><span>Subtotal</span><span>${formatINR(order.subtotal)}</span></div>
//         <div class="flex justify-between text-slate-600"><span>Discount</span><span>-${formatINR(order.discount)}</span></div>
//         <div class="flex justify-between text-slate-600"><span>Shipping</span><span>${order.shipping === 0 ? "FREE" : formatINR(order.shipping)}</span></div>
//         ${order.cod ? `<div class="flex justify-between text-slate-600"><span>COD Fee</span><span>${formatINR(order.cod)}</span></div>` : ""}
//         <div class="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2"><span>Total</span><span>${formatINR(order.totalAmount)}</span></div>
//       </div>
//     </div>`;
// }

// /* ---------------------------------------------------------
//    18. MOBILE MENU
// --------------------------------------------------------- */
// function closeMobileMenu() {
//   document.getElementById("mobile-menu")?.classList.add("hidden");
// }

// /* ---------------------------------------------------------
//    19. EVENT DELEGATION
// --------------------------------------------------------- */
// document.addEventListener("DOMContentLoaded", () => {
//   renderCategories();
//   renderFeatured();
//   renderNewArrivals();
//   renderBestSellers();
//   renderTestimonials();
//   renderFlashProducts();
//   initFlashSale();
//   updateCartCount();
//   updateWishlistCount();
//   navigateTo("home");

//   // Global click delegation
//   document.body.addEventListener("click", (e) => {
//     const addBtn = e.target.closest("[data-add-cart]");
//     if (addBtn) return addToCart(Number(addBtn.dataset.addCart));

//     const wishBtn = e.target.closest("[data-toggle-wishlist]");
//     if (wishBtn) return toggleWishlist(Number(wishBtn.dataset.toggleWishlist));

//     const qvBtn = e.target.closest("[data-open-quickview]");
//     if (qvBtn) return openProductModal(Number(qvBtn.dataset.openQuickview));

//     const navBtn = e.target.closest("[data-nav]");
//     if (navBtn) { e.preventDefault(); return navigateTo(navBtn.dataset.nav); }

//     const navToBtn = e.target.closest("[data-nav-to]");
//     if (navToBtn) return navigateTo(navToBtn.dataset.navTo);

//     const catBtn = e.target.closest("[data-goto-category]");
//     if (catBtn) {
//       shopState.category = catBtn.dataset.gotoCategory;
//       shopState.page = 1;
//       navigateTo("shop");
//       return;
//     }

//     const arrivalFilterBtn = e.target.closest("[data-arrival-filter]");
//     if (arrivalFilterBtn) {
//       newArrivalFilter = arrivalFilterBtn.dataset.arrivalFilter;
//       document.querySelectorAll("[data-arrival-filter]").forEach((b) => {
//         b.classList.toggle("bg-blue-600", b === arrivalFilterBtn);
//         b.classList.toggle("text-white", b === arrivalFilterBtn);
//         b.classList.toggle("bg-white", b !== arrivalFilterBtn);
//         b.classList.toggle("text-slate-600", b !== arrivalFilterBtn);
//       });
//       renderNewArrivals();
//       return;
//     }

//     const decBtn = e.target.closest("[data-decrease]");
//     if (decBtn) return decreaseQuantity(Number(decBtn.dataset.decrease));
//     const incBtn = e.target.closest("[data-increase]");
//     if (incBtn) return increaseQuantity(Number(incBtn.dataset.increase));
//     const remBtn = e.target.closest("[data-remove-cart]");
//     if (remBtn) return removeFromCart(Number(remBtn.dataset.removeCart));

//     const shopPageBtn = e.target.closest("[data-shop-page]");
//     if (shopPageBtn) { shopState.page = Number(shopPageBtn.dataset.shopPage); return renderShop(); }

//     const viewToggle = e.target.closest("[data-shop-view]");
//     if (viewToggle) {
//       shopState.view = viewToggle.dataset.shopView;
//       document.querySelectorAll("[data-shop-view]").forEach((b) => b.classList.toggle("bg-blue-600", b === viewToggle));
//       document.querySelectorAll("[data-shop-view]").forEach((b) => b.classList.toggle("text-white", b === viewToggle));
//       return renderShop();
//     }

//     const clearFiltersBtn = e.target.closest('[data-action="clear-filters"]');
//     if (clearFiltersBtn) {
//       shopState = { category: "All", sort: "featured", search: "", view: shopState.view, page: 1, perPage: 8, price: 6000, rating: 0 };
//       document.getElementById("shop-sort").value = "featured";
//       document.getElementById("shop-price-range").value = 6000;
//       document.getElementById("shop-price-label").textContent = formatINR(6000);
//       return renderShop();
//     }

//     const searchSelect = e.target.closest("[data-search-select]");
//     if (searchSelect) {
//       document.getElementById("search-suggestions").classList.add("hidden");
//       document.getElementById("global-search").value = "";
//       return openProductModal(Number(searchSelect.dataset.searchSelect));
//     }

//     const deliveryOpt = e.target.closest("[data-delivery-option]");
//     if (deliveryOpt) return selectDelivery(deliveryOpt.dataset.deliveryOption);

//     const paymentOpt = e.target.closest("[data-payment-option]");
//     if (paymentOpt) return selectPaymentMethod(paymentOpt.dataset.paymentOption);

//     const bankOpt = e.target.closest("[data-bank-option]");
//     if (bankOpt) {
//       document.querySelectorAll("[data-bank-option]").forEach((b) => b.classList.remove("border-blue-600", "bg-blue-50"));
//       bankOpt.classList.add("border-blue-600", "bg-blue-50");
//       return;
//     }
//     const walletOpt = e.target.closest("[data-wallet-option]");
//     if (walletOpt) {
//       document.querySelectorAll("[data-wallet-option]").forEach((b) => b.classList.remove("border-blue-600", "bg-blue-50"));
//       walletOpt.classList.add("border-blue-600", "bg-blue-50");
//       return;
//     }

//     if (e.target.closest("#quickview-overlay") || e.target.closest("#quickview-close")) return closeProductModal();
//     if (e.target.closest("#mobile-menu-toggle")) return document.getElementById("mobile-menu").classList.toggle("hidden");
//     if (e.target.closest("#mobile-menu-close")) return closeMobileMenu();
//     if (e.target.closest("#print-invoice-btn")) { navigateTo("invoice"); setTimeout(() => window.print(), 200); return; }
//     if (e.target.closest("#print-invoice-btn-2")) return window.print();
//     if (e.target.closest("#verify-upi-btn")) return verifyUPI();
//     if (e.target.closest("#apply-coupon-btn")) return applyCoupon();
//     if (e.target.closest("#pay-now-btn")) return processPayment();
//     if (e.target.closest("#retry-payment-btn")) return navigateTo("checkout");
//     if (e.target.closest("#change-payment-btn")) return navigateTo("checkout");

//     // close search suggestions on outside click
//     if (!e.target.closest("#search-wrap")) document.getElementById("search-suggestions")?.classList.add("hidden");
//   });

//   document.body.addEventListener("input", (e) => {
//     if (e.target.id === "global-search") handleSearchInput(e.target.value);
//     if (e.target.id === "shop-search") { shopState.search = e.target.value; shopState.page = 1; renderShop(); }
//     if (e.target.id === "shop-price-range") {
//       shopState.price = Number(e.target.value);
//       document.getElementById("shop-price-label").textContent = formatINR(shopState.price);
//       shopState.page = 1;
//       renderShop();
//     }
//     if (e.target.name === "card-number-input") {
//       let v = e.target.value.replace(/\D/g, "").slice(0, 16);
//       e.target.value = v.replace(/(.{4})/g, "$1 ").trim();
//     }
//     if (e.target.name === "card-expiry-input") {
//       let v = e.target.value.replace(/\D/g, "").slice(0, 4);
//       if (v.length > 2) v = v.slice(0, 2) + "/" + v.slice(2);
//       e.target.value = v;
//     }
//   });

//   document.body.addEventListener("change", (e) => {
//     if (e.target.name === "shop-cat") { shopState.category = e.target.value; shopState.page = 1; renderShop(); }
//     if (e.target.id === "shop-sort") { shopState.sort = e.target.value; renderShop(); }
//     if (e.target.name === "shop-rating") { shopState.rating = Number(e.target.value); shopState.page = 1; renderShop(); }
//   });

//   document.body.addEventListener("submit", (e) => {
//     if (e.target.id === "newsletter-form") {
//       e.preventDefault();
//       handleNewsletterSubmit(document.getElementById("newsletter-email").value);
//     }
//     if (e.target.id === "checkout-form") {
//       e.preventDefault();
//     }
//   });

//   document.addEventListener("keydown", (e) => {
//     if (e.key === "Escape") closeProductModal();
//   });
// });
