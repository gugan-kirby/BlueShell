/* =============================================================
   shared.js — BlueShell shared data, state, and utilities
   Loaded by every page before the page-specific script.
============================================================= */

/* ---------------------------------------------------------
   0. API CONFIG
   Set USE_API = true once the backend is running.
   Set USE_API = false to use the hardcoded fallback data.
   Set PRODUCTION_API_BASE when the API is hosted separately
   (e.g. the Cloudflare-hosted frontend), like "https://api.example.com/api".
--------------------------------------------------------- */
const PRODUCTION_API_BASE = "";
const IS_LOCALHOST        = ["localhost", "127.0.0.1"].includes(location.hostname);
const API_BASE  = IS_LOCALHOST ? "http://localhost:5000/api"
                : PRODUCTION_API_BASE || `${location.origin}/api`;   // same origin when Express serves the frontend
const USE_API   = true;
const TOKEN_KEY = "blueshell_token";
const USER_KEY  = "blueshell_user";

/* ── Session (JWT issued by the server on login/register) ── */
function authToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function saveSession(res) {
  if (res?.user && res?.token) {
    saveJSON(USER_KEY, res.user);
    try { localStorage.setItem(TOKEN_KEY, res.token); } catch (e) { /* unavailable */ }
  }
}
/* Drop everything tied to the signed-in user, so a guest never sees their orders, cart or wishlist */
function resetUserState() {
  cart = []; wishlist = []; orders = []; appliedCoupon = null;
  saveJSON(STORAGE.cart,     cart);
  saveJSON(STORAGE.wishlist, wishlist);
  saveJSON(STORAGE.orders,   orders);
  saveJSON(STORAGE.coupon,   null);
  if (typeof updateCartCount === "function")     updateCartCount();
  if (typeof updateWishlistCount === "function") updateWishlistCount();
}
function clearSession() {
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch (e) { /* unavailable */ }
  resetUserState();
}

/* Last API failure, for showing the server's message to the user.
   Read immediately after the awaited call, before any other await. */
let lastApiError = null;
function apiErrorMessage(fallback) {
  return lastApiError?.message || fallback;
}

/* Fetch wrapper — attaches the session token when signed in and unwraps
   the backend's { success, message, data } envelope. Returns null on failure;
   read apiErrorMessage() for the reason. Pass { auth: false } for calls that
   must not carry (or clear) the session, such as login and register. */
async function apiFetch(path, { auth = true, ...options } = {}) {
  lastApiError = null;
  const token = auth ? authToken() : null;
  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res  = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...headers, ...options.headers } });
    const body = await res.json().catch(() => ({}));
    /* Expired or revoked session: fall back to guest (only if it is still the session that was sent) */
    if (res.status === 401 && token && authToken() === token) {
      clearSession();
      if (typeof renderUserChip === "function") renderUserChip();
      if (typeof updateSidebarAuth === "function") updateSidebarAuth();
      if (typeof onSessionExpired === "function") onSessionExpired();
    }
    if (!res.ok) {
      lastApiError = { status: res.status, message: body?.message || "Something went wrong. Please try again." };
      return null;
    }
    return body && typeof body === "object" && "data" in body ? body.data : body;
  } catch (err) {
    lastApiError = { status: 0, message: "Can't reach the server. Please check your connection." };
    console.warn(`API call failed (${path}):`, err.message);
    return null;
  }
}

/* ── Auth helpers ── */
async function apiRegister(name, email, password, phone) {
  const res = await apiFetch("/auth/register", { auth: false, method: "POST", body: JSON.stringify({ name, email, password, phone }) });
  saveSession(res);
  return res;
}
async function apiLogin(email, password) {
  const res = await apiFetch("/auth/login", { auth: false, method: "POST", body: JSON.stringify({ email, password }) });
  saveSession(res);
  return res;
}
function currentUser() {
  return authToken() ? loadJSON(USER_KEY, null) : null;
}
function isLoggedIn() {
  return !!currentUser();
}
async function apiLogout() {
  /* apiFetch reads the token synchronously, so it must be called before clearSession() */
  const p = apiFetch("/auth/logout", { method: "POST" });
  clearSession();
  await p;
}

/* ─── Simple identifier for cart/wishlist (user id or generated guest id) ── */
function guestId() {
  let id = localStorage.getItem("blueshell_guest_id");
  if (!id) {
    id = "guest_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    localStorage.setItem("blueshell_guest_id", id);
  }
  return id;
}
function activeUserId() {
  const u = currentUser();
  return u ? u._id : guestId();
}

/* ─── Product helpers ──────────────────────────────────── */
async function apiGetProducts(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return await apiFetch(`/products?${qs}`);
}
async function apiGetAllProducts()  { return await apiFetch("/products/all"); }
async function apiGetFeatured()    { return await apiFetch("/products/featured"); }
async function apiGetBestSellers() { return await apiFetch("/products/best-sellers"); }
async function apiGetNewArrivals() { return await apiFetch("/products/new-arrivals"); }
async function apiGetDeals()       { return await apiFetch("/products/deals"); }

/* ─── Cart helpers — keyed by a simple user/guest identifier ── */
async function apiGetCart()                            { return await apiFetch(`/cart/${activeUserId()}`); }
async function apiAddToCart(productId, quantity = 1)   { return await apiFetch("/cart", { method: "POST", body: JSON.stringify({ userId: activeUserId(), productId, quantity }) }); }
async function apiUpdateCart(productId, quantity)      { return await apiFetch(`/cart/${activeUserId()}/items/${productId}`, { method: "PUT", body: JSON.stringify({ quantity }) }); }
async function apiRemoveFromCart(productId)            { return await apiFetch(`/cart/${activeUserId()}/items/${productId}`, { method: "DELETE" }); }
async function apiClearCart()                          { return await apiFetch(`/cart/clear/${activeUserId()}`, { method: "DELETE" }); }
async function apiApplyCoupon(code)                    { return await apiFetch("/cart/coupon", { method: "POST", body: JSON.stringify({ userId: activeUserId(), code }) }); }

/* ─── Order helpers ────────────────────────────────────── */
async function apiCreateOrder(shippingAddress, paymentMethod) {
  return await apiFetch("/orders", { method: "POST", body: JSON.stringify({ shippingAddress, paymentMethod }) });
}
async function apiGetMyOrders() {
  const u = currentUser();
  return u ? await apiFetch(`/orders/user/${u._id}`) : [];
}

/* ─── Wishlist helpers ─────────────────────────────────── */
async function apiGetWishlist()                 { return await apiFetch(`/wishlist?userId=${encodeURIComponent(activeUserId())}`); }
async function apiToggleWishlist(productId)     { return await apiFetch("/wishlist/toggle", { method: "POST", body: JSON.stringify({ userId: activeUserId(), productId }) }); }
async function apiAddToWishlist(productId)      { return await apiFetch("/wishlist", { method: "POST", body: JSON.stringify({ userId: activeUserId(), productId }) }); }
async function apiUpdateWishlist(productIds)    { return await apiFetch("/wishlist", { method: "PUT", body: JSON.stringify({ userId: activeUserId(), productIds }) }); }
async function apiRemoveFromWishlist(productId) { return await apiFetch(`/wishlist/${productId}?userId=${encodeURIComponent(activeUserId())}`, { method: "DELETE" }); }
async function apiClearWishlist()               { return await apiFetch(`/wishlist/clear/${activeUserId()}`, { method: "DELETE" }); }

/* ─── Banner / category helpers (dynamic homepage content) ── */
async function apiGetBanners()       { return await apiFetch("/banners"); }
async function apiGetStoreCategories(){ return await apiFetch("/categories"); }

/* ─── Contact helpers ──────────────────────────────────── */
async function apiSendContact(name, email, subject, message) {
  return await apiFetch("/contact", { method: "POST", body: JSON.stringify({ name, email, subject, message }) });
}

/* ─── Profile helpers ──────────────────────────────────── */
async function apiGetProfile() {
  return isLoggedIn() ? await apiFetch("/auth/profile") : null;
}
async function apiUpdateProfile(data) {
  return await apiFetch("/auth/profile", { method: "PUT", body: JSON.stringify(data) });
}

/* ─── Payment helpers ──────────────────────────────────── */
async function apiCreatePayment(orderId, paymentMethod, paymentDetails) {
  return await apiFetch("/payments", { method: "POST", body: JSON.stringify({ orderId, paymentMethod, paymentDetails }) });
}
async function apiGetMyPayments() {
  const u = currentUser();
  return u ? await apiFetch(`/payments/user/${u._id}`) : [];
}

/* ---------------------------------------------------------
   1. DATA
--------------------------------------------------------- */
let products = [];

const categoryMeta = [
  { name: "Men",         icon: "shirt" },
  { name: "Women",       icon: "dress" },
  { name: "Shoes",       icon: "shoe" },
  { name: "Accessories", icon: "bag" },
  { name: "Beauty",      icon: "drop" },
  { name: "Electronics", icon: "bolt" },
  { name: "Home",        icon: "home" },
  { name: "Sports",      icon: "dumbbell" },
];

const testimonials = [
  { name: "Ananya Rao",   rating: 5, text: "The quality feels genuinely premium and delivery was faster than I expected. BlueShell is now my default for everyday shopping.", verified: true },
  { name: "Karthik Iyer", rating: 5, text: "Easy returns made me trust the brand instantly. Ordered a jacket that didn't fit and the exchange was painless.", verified: true },
  { name: "Meera Nair",   rating: 4, text: "Great range of products and the checkout experience is the smoothest I've used on any store this size.", verified: true },
];

const COUPONS = {
  BLUESHELL10: 0.10,
  WELCOME20:   0.20,
  SAVE500:     500,
};

/* ---------------------------------------------------------
   2. IMAGES
--------------------------------------------------------- */
const PRODUCT_IMAGES = {
  watch1:      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=85&fit=crop",
  watch2:      "https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=600&q=85&fit=crop",
  earbuds:     "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&q=85&fit=crop",
  speaker:     "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600&q=85&fit=crop",
  menshirt:    "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=600&q=85&fit=crop",
  menchino:    "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=600&q=85&fit=crop",
  menjacket:   "https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600&q=85&fit=crop",
  womendress:  "https://images.unsplash.com/photo-1572804013427-4d7ca7268217?w=600&q=85&fit=crop",
  womenblouse: "https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?w=600&q=85&fit=crop",
  womenjeans:  "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=600&q=85&fit=crop",
  shoe1:       "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600&q=85&fit=crop",
  shoe2:       "https://images.unsplash.com/photo-1608231387042-66d1773070a5?w=600&q=85&fit=crop",
  shoe3:       "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?w=600&q=85&fit=crop",
  wallet:      "https://images.unsplash.com/photo-1627123424574-724758594e93?w=600&q=85&fit=crop",
  sunglasses:  "https://images.unsplash.com/photo-1572635196237-14b3f281503f?w=600&q=85&fit=crop",
  totebag:     "https://images.unsplash.com/photo-1614179924047-e1ab49a0a0cf?w=600&q=85&fit=crop",
  serum:       "https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600&q=85&fit=crop",
  lotion:      "https://images.unsplash.com/photo-1601049676869-702ea24cfd58?w=600&q=85&fit=crop",
  pourover:    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&q=85&fit=crop",
  throw:       "https://images.unsplash.com/photo-1600369672770-985fd30004eb?w=600&q=85&fit=crop",
  yogamat:     "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600&q=85&fit=crop",
  dumbbell:    "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=600&q=85&fit=crop",

  // ── Mobiles ────────────────────────────────────────────────────────────────
  samsung_s24:      "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=600&q=85&fit=crop",
  samsung_a55:      "https://images.unsplash.com/photo-1585060544812-6b45742d762f?w=600&q=85&fit=crop",
  iphone15pro:      "https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&q=85&fit=crop",
  iphone14:         "https://images.unsplash.com/photo-1663499482523-1c0c1bae4ce1?w=600&q=85&fit=crop",

  // ── Apple Watches ──────────────────────────────────────────────────────────
  applewatch9:      "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600&q=85&fit=crop",
  applewatchultra:  "https://images.unsplash.com/photo-1434494878577-86c23bcb06b9?w=600&q=85&fit=crop",

  // ── Tablets ────────────────────────────────────────────────────────────────
  ipadpro:          "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=600&q=85&fit=crop",
  samsungtab:       "https://images.unsplash.com/photo-1561154464-82e9adf32764?w=600&q=85&fit=crop",

  // ── Laptops ────────────────────────────────────────────────────────────────
  macbook:          "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600&q=85&fit=crop",
  dell_xps:         "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=600&q=85&fit=crop",
  hp_gaming:        "https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=600&q=85&fit=crop",

  // ── TVs ────────────────────────────────────────────────────────────────────
  samsung_tv:       "https://images.unsplash.com/photo-1593784991095-a205069470b6?w=600&q=85&fit=crop",
  sony_tv:          "https://images.unsplash.com/photo-1461151304267-38535e780c79?w=600&q=85&fit=crop",

  // ── Gaming ─────────────────────────────────────────────────────────────────
  ps5:              "https://images.unsplash.com/photo-1607853202273-797f1c22a38e?w=600&q=85&fit=crop",
  ps5_controller:   "https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?w=600&q=85&fit=crop",

  // ── Home Appliances ────────────────────────────────────────────────────────
  washing_machine:  "https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?w=600&q=85&fit=crop",
  dyson_vacuum:     "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=600&q=85&fit=crop",
  instant_pot:      "https://images.unsplash.com/photo-1585515320310-259814833e62?w=600&q=85&fit=crop",
  air_fryer:        "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=600&q=85&fit=crop",
  refrigerator:     "https://images.unsplash.com/photo-1584568694244-14fbdf83bd30?w=600&q=85&fit=crop",
};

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

const HERO_IMAGE   = "https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=900&q=90&fit=crop";
const BANNER_IMAGE = "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1400&q=90&fit=crop";

function productImage(key, w = 480, h = 480, category = null) {
  if (key && /^https?:\/\//i.test(key)) return key;
  if (PRODUCT_IMAGES[key]) return PRODUCT_IMAGES[key];
  if (CATEGORY_IMAGES[key]) return CATEGORY_IMAGES[key];
  const cat = category || (() => { const p = products.find((prod) => prod.image === key); return p ? p.category : null; })();
  if (cat && CATEGORY_IMAGES[cat]) return CATEGORY_IMAGES[cat];
  return `https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=${w}&q=85&fit=crop`;
}

/* ---------------------------------------------------------
   3. STORAGE / STATE
--------------------------------------------------------- */
const STORAGE = {
  cart:     "blueshell_cart",
  wishlist: "blueshell_wishlist",
  orders:   "blueshell_orders",
  user:     USER_KEY,
  coupon:   "blueshell_coupon",
};

function loadJSON(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* unavailable */ }
}

let cart     = loadJSON(STORAGE.cart,     []);
let wishlist = loadJSON(STORAGE.wishlist, []);
let orders   = loadJSON(STORAGE.orders,   []);
let appliedCoupon = loadJSON(STORAGE.coupon, null);

/* Sessions from before the token change: user saved but no token. Drop them and their cached orders (addresses). */
if (!authToken() && loadJSON(USER_KEY, null)) clearSession();

/* ── API product loading ───────────────────────────────── */
async function loadProductsFromAPI() {
  if (!USE_API) return;
  try {
    const data = await apiFetch("/products/all");
    if (data && data.products && data.products.length) {
      products = data.products.map((p) => ({
        id:       p._id,
        name:     p.name,
        category: p.category,
        price:    p.price,
        oldPrice: p.oldPrice,
        discount: p.discount,
        rating:   p.rating,
        reviews:  p.reviews,
        image:    p.image,
        badge:    p.badge || "",
        stock:    p.stock || 0,
      }));
      console.log("[Products] Loaded " + products.length + " products from backend");
    } else {
      console.warn("[Products] Backend returned 0 products");
    }
  } catch (e) {
    console.error("[Products] API load failed:", e.message);
    toast("Failed to load products from server", "error");
  }
}

async function syncCartFromAPI() {
  if (!USE_API || !isLoggedIn()) return; /* guests keep their local state */
  try {
    const data = await apiGetCart();
    if (data && data.items) {
      cart = data.items.map((i) => ({
        id:  typeof i.product === "object" ? i.product._id : i.product,
        qty: i.quantity,
      }));
      saveJSON(STORAGE.cart, cart);
      updateCartCount();
    }
  } catch (e) { /* ignore */ }
}

async function syncOrdersFromAPI() {
  if (!USE_API || !isLoggedIn()) return;
  try {
    const data = await apiGetMyOrders();
    if (Array.isArray(data)) {
      orders = data.map((o) => ({
        orderId:      o._id,
        products:     o.orderItems.map((i) => ({ id: i.product, qty: i.quantity, name: i.name, price: i.price })),
        customer:     o.shippingAddress || {},
        subtotal:     o.itemsPrice,
        discount:     o.discountAmount || 0,
        shipping:     o.deliveryFee || 0,
        cod:          0,
        totalAmount:  o.totalPrice,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        orderStatus:  o.status === "Delivered" ? "DELIVERED" : "CONFIRMED",
        createdAt:    o.createdAt,
      }));
      saveJSON(STORAGE.orders, orders);
    }
  } catch (e) { /* ignore */ }
}

/* Local wishlist = ids of the products the API returned */
function applyWishlistFromAPI(data) {
  wishlist = data.map((p) => String(p._id || p));
  saveJSON(STORAGE.wishlist, wishlist);
  updateWishlistCount();
}

async function syncWishlistFromAPI() {
  if (!USE_API || !isLoggedIn()) return; /* guests keep their local state */
  try {
    const data = await apiGetWishlist();
    if (Array.isArray(data)) applyWishlistFromAPI(data);
  } catch (e) { /* ignore */ }
}

let selectedDeliveryFee   = 0;
let selectedPaymentMethod = null;
let currentOrder          = null;

/* ---------------------------------------------------------
   4. UTILITIES
--------------------------------------------------------- */
function formatINR(n) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
function starString(rating) {
  const full = Math.round(rating);
  return "★".repeat(full) + "☆".repeat(5 - full);
}
function findProduct(id) {
  return products.find((p) => String(p.id) === String(id));
}
function toast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const colors = { success: "bg-emerald-600", error: "bg-red-600", info: "bg-slate-800" };
  const el = document.createElement("div");
  el.className = `${colors[type]} text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 animate-[fadeIn_.25s_ease]`;
  const span = document.createElement("span");
  span.textContent = message; /* plain text: server messages are never parsed as HTML */
  el.appendChild(span);
  container.appendChild(el);
  setTimeout(() => {
    el.classList.add("opacity-0", "-translate-y-2");
    el.style.transition = "all .3s ease";
    setTimeout(() => el.remove(), 300);
  }, 2400);
}
function emptyStateHTML(title, sub, action) {
  return `
  <div class="col-span-full flex flex-col items-center justify-center text-center py-20 gap-3">
    <div class="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center text-blue-500 text-2xl">✕</div>
    <p class="font-semibold text-slate-900">${esc(title)}</p>
    <p class="text-sm text-slate-500">${esc(sub)}</p>
    ${action ? `<button data-action="${esc(action)}" class="mt-2 text-sm font-semibold text-blue-600 hover:underline">Clear filters</button>` : ""}
  </div>`;
}
function alertHTML(text, type) {
  const styles = { success: "bg-emerald-50 text-emerald-700 border-emerald-200", error: "bg-red-50 text-red-600 border-red-200" };
  return `<div class="text-xs font-medium border ${styles[type]} rounded-lg px-3 py-2 mt-2">${esc(text)}</div>`;
}

/* ---------------------------------------------------------
   5. PRODUCT CARD HTML
--------------------------------------------------------- */
function productCardHTML(p) {
  const inWishlist = wishlist.includes(String(p.id));
  return `
  <div class="product-card group relative bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition duration-300 overflow-hidden flex flex-col">
    <div class="relative overflow-hidden aspect-square bg-slate-50 cursor-pointer" data-open-quickview="${esc(p.id)}">
      <img src="${safeUrl(productImage(p.image))}" alt="${esc(p.name)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
      ${p.discount ? `<span class="absolute top-3 right-3 bg-blue-600 text-white text-xs font-semibold px-2 py-1 rounded-full">-${Number(p.discount)}%</span>` : ""}
      ${p.badge ? `<span class="absolute top-3 left-3 bg-amber-500 text-white text-[11px] font-semibold px-2 py-1 rounded-full">${esc(p.badge)}</span>` : ""}
      <button data-toggle-wishlist="${esc(p.id)}" aria-label="Toggle wishlist" class="absolute bottom-3 right-3 z-10 w-9 h-9 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow hover:scale-110 transition ${inWishlist ? "text-blue-600" : "text-slate-500"}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="${inWishlist ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-7.5-4.6-10-9.1C.6 8.3 2.4 4.5 6 4c2.1-.3 3.9.8 6 3.1C14.1 4.8 15.9 3.7 18 4c3.6.5 5.4 4.3 4 7.9C19.5 16.4 12 21 12 21z"/></svg>
      </button>
      <div class="absolute inset-x-3 bottom-14 pointer-events-none group-hover:pointer-events-auto opacity-0 group-hover:opacity-100 transition translate-y-2 group-hover:translate-y-0">
        <button data-open-quickview="${esc(p.id)}" class="w-full bg-white/95 text-slate-900 text-xs font-semibold py-2 rounded-lg shadow hover:bg-white">Quick View</button>
      </div>
    </div>
    <div class="p-4 flex flex-col gap-1 flex-1">
      <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
      <h3 class="text-sm font-semibold text-slate-900 leading-snug">${esc(p.name)}</h3>
      <div class="flex items-center gap-1 text-amber-500 text-xs">
        <span>${starString(p.rating)}</span>
        <span class="text-slate-400">(${Number(p.reviews)})</span>
      </div>
      <div class="mt-1 flex items-baseline gap-2">
        <span class="text-base font-bold text-slate-900">${formatINR(p.price)}</span>
        ${p.oldPrice ? `<span class="text-xs text-slate-400 line-through">${formatINR(p.oldPrice)}</span>` : ""}
      </div>
      <button data-add-cart="${esc(p.id)}" class="mt-3 w-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold py-2.5 rounded-lg transition">Add to Cart</button>
    </div>
  </div>`;
}

function productListRowHTML(p) {
  const inWishlist = wishlist.includes(String(p.id));
  return `
  <div class="flex gap-4 bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition p-4">
    <div class="relative w-32 h-32 shrink-0 rounded-xl overflow-hidden bg-slate-50 cursor-pointer" data-open-quickview="${esc(p.id)}">
      <img src="${safeUrl(productImage(p.image))}" class="w-full h-full object-cover" alt="${esc(p.name)}"/>
      ${p.discount ? `<span class="absolute top-2 right-2 bg-blue-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">-${Number(p.discount)}%</span>` : ""}
    </div>
    <div class="flex-1 flex flex-col justify-center gap-1">
      <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
      <h3 class="text-sm font-semibold text-slate-900">${esc(p.name)}</h3>
      <div class="flex items-center gap-1 text-amber-500 text-xs"><span>${starString(p.rating)}</span><span class="text-slate-400">(${Number(p.reviews)})</span></div>
      <div class="flex items-baseline gap-2">
        <span class="text-base font-bold text-slate-900">${formatINR(p.price)}</span>
        ${p.oldPrice ? `<span class="text-xs text-slate-400 line-through">${formatINR(p.oldPrice)}</span>` : ""}
      </div>
    </div>
    <div class="flex flex-col gap-2 justify-center">
      <button data-add-cart="${esc(p.id)}" class="bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold px-4 py-2 rounded-lg transition">Add to Cart</button>
      <button data-toggle-wishlist="${esc(p.id)}" class="text-xs font-semibold px-4 py-2 rounded-lg border ${inWishlist ? "border-blue-600 text-blue-600" : "border-slate-300 text-slate-600"}">Wishlist</button>
    </div>
  </div>`;
}

/* ---------------------------------------------------------
   6. CART FUNCTIONS
--------------------------------------------------------- */
async function addToCart(id, qty = 1) {
  if (isLoggedIn()) {
    const result = await apiAddToCart(id, qty);
    if (result && !result.message) {
      await syncCartFromAPI();
      toast("Added to cart");
    } else {
      console.error("[Cart] Add failed:", result?.message);
      toast("Failed to add to cart", "error");
    }
    return;
  }
  const existing = cart.find((c) => String(c.id) === String(id));
  if (existing) existing.qty += qty;
  else cart.push({ id, qty });
  saveJSON(STORAGE.cart, cart);
  updateCartCount();
  toast("Added to cart");
}
async function removeFromCart(id) {
  if (isLoggedIn()) {
    await apiRemoveFromCart(id);
    await syncCartFromAPI();
    toast("Removed from cart", "info");
    return;
  }
  cart = cart.filter((c) => String(c.id) !== String(id));
  saveJSON(STORAGE.cart, cart);
  updateCartCount();
  toast("Removed from cart", "info");
}
async function increaseQuantity(id) {
  if (isLoggedIn()) {
    const item = cart.find((c) => String(c.id) === String(id));
    if (item) {
      const result = await apiUpdateCart(id, item.qty + 1);
      if (!result || result.message) {
        console.error("[Cart] Update failed:", result?.message);
        toast("Failed to update cart", "error");
        return;
      }
    }
    await syncCartFromAPI();
    return;
  }
  const item = cart.find((c) => String(c.id) === String(id));
  if (item) item.qty++;
  saveJSON(STORAGE.cart, cart);
  updateCartCount();
}
async function decreaseQuantity(id) {
  if (isLoggedIn()) {
    const item = cart.find((c) => String(c.id) === String(id));
    if (item) {
      const newQty = Math.max(1, item.qty - 1);
      const result = await apiUpdateCart(id, newQty);
      if (!result || result.message) {
        console.error("[Cart] Update failed:", result?.message);
        toast("Failed to update cart", "error");
        return;
      }
    }
    await syncCartFromAPI();
    return;
  }
  const item = cart.find((c) => String(c.id) === String(id));
  if (item) item.qty = Math.max(1, item.qty - 1);
  saveJSON(STORAGE.cart, cart);
  updateCartCount();
}
function calculateSubtotal() {
  return cart.reduce((sum, c) => { const p = findProduct(c.id); return p ? sum + p.price * c.qty : sum; }, 0);
}
function calculateDiscount(subtotal) {
  if (!appliedCoupon) return 0;
  const rule = COUPONS[appliedCoupon];
  if (!rule) return 0;
  return rule < 1 ? subtotal * rule : Math.min(rule, subtotal);
}
function calculateShipping(subtotal) {
  if (subtotal === 0) return 0;
  if (selectedDeliveryFee) return selectedDeliveryFee;
  return subtotal >= 999 ? 0 : 99;
}
function calculateCODFee() { return selectedPaymentMethod === "cod" ? 40 : 0; }
function calculateTotal() {
  const subtotal  = calculateSubtotal();
  const discount  = calculateDiscount(subtotal);
  const shipping  = calculateShipping(subtotal);
  const cod       = calculateCODFee();
  return { subtotal, discount, shipping, cod, total: Math.max(0, subtotal - discount + shipping + cod) };
}
function updateCartCount() {
  const count = cart.reduce((sum, c) => sum + c.qty, 0);
  document.querySelectorAll(".cart-count").forEach((el) => {
    el.textContent = count;
    el.classList.toggle("hidden", count === 0);
  });
}

/* ---------------------------------------------------------
   7. WISHLIST FUNCTIONS
--------------------------------------------------------- */
function toggleWishlist(id) {
  if (wishlist.includes(String(id))) removeFromWishlist(id);
  else addToWishlist(id);
}
async function addToWishlist(id) {
  const sid = String(id);
  if (isLoggedIn()) {
    const result = await apiAddToWishlist(sid);
    if (Array.isArray(result)) {
      applyWishlistFromAPI(result);
      toast("Added to wishlist");
    } else {
      console.error("[Wishlist] Add failed:", apiErrorMessage("unknown error"));
      toast(apiErrorMessage("Failed to add to wishlist"), "error");
    }
    return;
  }
  if (!wishlist.includes(sid)) wishlist.push(sid);
  saveJSON(STORAGE.wishlist, wishlist);
  updateWishlistCount();
  toast("Added to wishlist");
}
async function removeFromWishlist(id) {
  const sid = String(id);
  if (isLoggedIn()) {
    const result = await apiRemoveFromWishlist(sid);
    if (Array.isArray(result)) {
      applyWishlistFromAPI(result);
      toast("Removed from wishlist", "info");
    } else {
      console.error("[Wishlist] Remove failed:", apiErrorMessage("unknown error"));
      toast(apiErrorMessage("Failed to remove from wishlist"), "error");
    }
    return;
  }
  wishlist = wishlist.filter((w) => w !== sid);
  saveJSON(STORAGE.wishlist, wishlist);
  updateWishlistCount();
  toast("Removed from wishlist", "info");
}
function updateWishlistCount() {
  document.querySelectorAll(".wishlist-count").forEach((el) => {
    el.textContent = wishlist.length;
    el.classList.toggle("hidden", wishlist.length === 0);
  });
}

/* ---------------------------------------------------------
   8. QUICK VIEW MODAL
--------------------------------------------------------- */
let quickViewQty = 1;
function openProductModal(id) {
  const p = findProduct(id);
  if (!p) return;
  quickViewQty = 1;
  const modal = document.getElementById("quickview-modal");
  if (!modal) return;
  const inWishlist = wishlist.includes(String(p.id));
  document.getElementById("quickview-body").innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
      <div class="rounded-2xl overflow-hidden bg-slate-50 aspect-square">
        <img src="${safeUrl(productImage(p.image, 700, 700))}" class="w-full h-full object-cover" alt="${esc(p.name)}"/>
      </div>
      <div class="flex flex-col gap-3">
        <p class="text-xs uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
        <h2 class="text-2xl font-bold text-slate-900">${esc(p.name)}</h2>
        <div class="flex items-center gap-2 text-amber-500 text-sm"><span>${starString(p.rating)}</span><span class="text-slate-400">${Number(p.rating)} (${Number(p.reviews)} reviews)</span></div>
        <div class="flex items-baseline gap-3">
          <span class="text-2xl font-bold text-slate-900">${formatINR(p.price)}</span>
          ${p.oldPrice ? `<span class="text-sm text-slate-400 line-through">${formatINR(p.oldPrice)}</span><span class="text-sm font-semibold text-emerald-600">-${Number(p.discount)}%</span>` : ""}
        </div>
        <p class="text-sm text-slate-600 leading-relaxed">Crafted for everyday premium living, ${esc(p.name)} pairs quality materials with a considered finish. Part of the BlueShell ${esc(p.category)} collection.</p>
        <div class="flex items-center gap-3 mt-2">
          <span class="text-sm font-medium text-slate-700">Quantity</span>
          <div class="flex items-center border border-slate-300 rounded-lg overflow-hidden">
            <button id="qv-dec" class="px-3 py-1.5 hover:bg-slate-100">−</button>
            <span id="qv-qty" class="px-4 py-1.5 text-sm font-semibold">1</span>
            <button id="qv-inc" class="px-3 py-1.5 hover:bg-slate-100">+</button>
          </div>
        </div>
        <div class="flex gap-3 mt-3">
          <button id="qv-add-cart" class="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition">Add to Cart</button>
          <button id="qv-wishlist" class="w-12 h-12 rounded-xl border border-slate-300 flex items-center justify-center ${inWishlist ? "text-blue-600 border-blue-400" : "text-slate-500"}">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="${inWishlist ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2"><path d="M12 21s-7.5-4.6-10-9.1C.6 8.3 2.4 4.5 6 4c2.1-.3 3.9.8 6 3.1C14.1 4.8 15.9 3.7 18 4c3.6.5 5.4 4.3 4 7.9C19.5 16.4 12 21 12 21z"/></svg>
          </button>
        </div>
      </div>
    </div>`;
  modal.classList.remove("hidden");
  document.body.classList.add("overflow-hidden");
  document.getElementById("qv-inc").onclick = () => { quickViewQty++; document.getElementById("qv-qty").textContent = quickViewQty; };
  document.getElementById("qv-dec").onclick = () => { quickViewQty = Math.max(1, quickViewQty - 1); document.getElementById("qv-qty").textContent = quickViewQty; };
  document.getElementById("qv-add-cart").onclick = () => { addToCart(p.id, quickViewQty); closeProductModal(); };
  document.getElementById("qv-wishlist").onclick = () => { toggleWishlist(p.id); openProductModal(p.id); };
}
function closeProductModal() {
  const modal = document.getElementById("quickview-modal");
  if (modal) modal.classList.add("hidden");
  document.body.classList.remove("overflow-hidden");
}

/* ---------------------------------------------------------
   9. SEARCH SUGGESTIONS
--------------------------------------------------------- */
function handleSearchInput(value) {
  const box = document.getElementById("search-suggestions");
  if (!box) return;
  if (!value.trim()) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  const q = value.trim().toLowerCase();
  const matches = products.filter((p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)).slice(0, 6);
  if (matches.length === 0) {
    box.innerHTML = `<div class="px-4 py-3 text-sm text-slate-500">No products found.</div>`;
  } else {
    box.innerHTML = matches.map((p) => `
      <button data-search-select="${esc(p.id)}" class="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-blue-50 text-left">
        <img src="${safeUrl(productImage(p.image))}" class="w-9 h-9 rounded-md object-cover" alt=""/>
        <div>
          <p class="text-sm font-medium text-slate-900">${esc(p.name)}</p>
          <p class="text-xs text-slate-400">${esc(p.category)} · ${formatINR(p.price)}</p>
        </div>
      </button>`).join("");
  }
  box.classList.remove("hidden");
}

/* ---------------------------------------------------------
   10. DYNAMIC USERNAME (DOM)
   Before login the header shows "Guest User".
   After login it shows the real name (+"Admin" badge for admins).
   Updated via DOM manipulation — never hardcoded in pages.
--------------------------------------------------------- */
function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}

/* For src/href attributes: http(s) URLs and same-site relative paths only.
   Uses the browser's own URL parser, so tab/newline/control-char tricks can't
   hide a scheme. Returns an attribute-safe (escaped) string. */
function safeUrl(url, fallback = "#") {
  const s = String(url ?? "").trim();
  if (!s || /[\u0000- \\]/.test(s)) return esc(fallback);
  try {
    const u = new URL(s, location.href);
    if (u.protocol !== "http:" && u.protocol !== "https:") return esc(fallback);
    return esc(s);
  } catch {
    return esc(fallback);
  }
}

function renderUserChip() {
  const link = document.querySelector('header a[href="account.html"]');
  if (!link) return;
  const u = currentUser();
  const icon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21a8 8 0 1 0-16 0"/><circle cx="12" cy="7" r="4"/></svg>`;
  if (u) {
    const badge = u.role === "admin"
      ? `<span class="text-[10px] font-bold bg-brand-600 text-white px-1.5 py-0.5 rounded-full uppercase tracking-wide">Admin</span>`
      : "";
    link.innerHTML = `${icon}<span class="font-semibold">${esc(u.name)}</span>${badge}`;
    if (u.role === "admin" && !document.getElementById("nav-admin-link")) {
      const dash = document.createElement("a");
      dash.id = "nav-admin-link";
      dash.href = "admin-dashboard.html";
      dash.className = "hidden md:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition";
      dash.textContent = "Dashboard";
      link.parentElement.insertBefore(dash, link);
    }
  } else {
    link.innerHTML = `${icon}<span>Guest User</span>`;
    document.getElementById("nav-admin-link")?.remove();
  }
}

/* ---------------------------------------------------------
   11. MOBILE MENU
--------------------------------------------------------- */
function closeMobileMenu() {
  const m = document.getElementById("mobile-menu");
  if (m) m.classList.add("hidden");
}

/* ---------------------------------------------------------
   11. COMMON EVENT WIRING (called once per page on DOMContentLoaded)
--------------------------------------------------------- */
function initSharedEvents() {
  updateCartCount();
  updateWishlistCount();
  renderUserChip();

  document.body.addEventListener("click", (e) => {
    // add to cart
    const addBtn = e.target.closest("[data-add-cart]");
    if (addBtn) { addToCart(addBtn.dataset.addCart); return; }

    // wishlist toggle
    const wishBtn = e.target.closest("[data-toggle-wishlist]");
    if (wishBtn) {
      toggleWishlist(wishBtn.dataset.toggleWishlist);
      // re-render cards on the same page if a grid helper is registered
      if (typeof refreshPageGrids === "function") refreshPageGrids();
      return;
    }

    // quick view
    const qvBtn = e.target.closest("[data-open-quickview]");
    if (qvBtn) return openProductModal(qvBtn.dataset.openQuickview);

    // search suggestion select
    const searchSel = e.target.closest("[data-search-select]");
    if (searchSel) {
      const box = document.getElementById("search-suggestions");
      if (box) box.classList.add("hidden");
      const inp = document.getElementById("global-search");
      if (inp) inp.value = "";
      return openProductModal(searchSel.dataset.searchSelect);
    }

    // quickview close
    if (e.target.closest("#quickview-overlay") || e.target.closest("#quickview-close")) return closeProductModal();

    // mobile menu
    if (e.target.closest("#mobile-menu-toggle")) {
      const m = document.getElementById("mobile-menu");
      if (m) m.classList.toggle("hidden");
      return;
    }
    if (e.target.closest("#mobile-menu-close")) return closeMobileMenu();

    // close search on outside click
    if (!e.target.closest("#search-wrap")) {
      const box = document.getElementById("search-suggestions");
      if (box) box.classList.add("hidden");
    }
  });

  document.body.addEventListener("input", (e) => {
    if (e.target.id === "global-search") handleSearchInput(e.target.value);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeProductModal();
  });
}
