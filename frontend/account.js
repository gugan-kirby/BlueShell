/* =============================================================
   account.js — Account page: Cart, Wishlist, Orders, Profile,
                Checkout, Order Tracking, Invoice
============================================================= */

/* ---------------------------------------------------------
   TAB ROUTING
--------------------------------------------------------- */
const TABS = ["cart", "wishlist", "orders", "profile", "checkout", "success", "failed", "tracking", "invoice", "login"];

function renderStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, el.dataset.iconClass || "w-5 h-5");
  });
}

function showTab(id) {
  TABS.forEach((t) => {
    const el = document.getElementById("tab-" + t);
    if (el) el.classList.toggle("hidden", t !== id);
  });
  // update sidebar active state
  document.querySelectorAll("#account-sidebar [data-tab]").forEach((btn) => {
    const active = btn.dataset.tab === id;
    btn.classList.toggle("bg-stone-100", active);
    btn.classList.toggle("text-stone-900", active);
    btn.classList.toggle("font-medium", active);
    btn.classList.toggle("text-stone-600", !active);
    if (active) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
  });
  updateSidebarAuth();
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (id === "cart")     renderCart();
  if (id === "wishlist") renderWishlist();
  if (id === "orders")   renderOrders();
  if (id === "checkout") renderCheckoutSummary();
  if (id === "tracking") renderTracking();
  if (id === "invoice")  renderInvoice();
  if (id === "profile")  loadProfile();
}

/* ---------------------------------------------------------
   READ HASH (e.g. account.html#cart)
--------------------------------------------------------- */
function readHashTab() {
  const hash = window.location.hash.replace("#", "");
  if (TABS.includes(hash)) return hash;
  return isLoggedIn() ? "cart" : "login";
}

/* ---------------------------------------------------------
   CART
--------------------------------------------------------- */
function renderCart() {
  const wrap = document.getElementById("cart-items");
  if (!wrap) return;
  if (cart.length === 0) {
    wrap.innerHTML = emptyStateHTML("Your cart is empty.", "Looks like you haven't added anything yet.", null) +
      `<div class="text-center -mt-6"><a href="shop.html" class="link text-sm">Continue shopping</a></div>`;
    const panel = document.getElementById("cart-summary-panel");
    if (panel) panel.classList.add("opacity-50", "pointer-events-none");
  } else {
    const panel = document.getElementById("cart-summary-panel");
    if (panel) panel.classList.remove("opacity-50", "pointer-events-none");
    wrap.innerHTML = cart.map((c) => {
      const p = findProduct(c.id);
      if (!p) return "";
      return `
      <div class="card flex gap-4 p-4">
        <img src="${safeUrl(productImage(p.image))}" class="h-24 w-24 shrink-0 rounded-lg object-cover" alt="${esc(p.name)}"/>
        <div class="flex min-w-0 flex-1 flex-col justify-between gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="eyebrow">${esc(p.category)}</p>
              <p class="truncate text-sm font-medium">${esc(p.name)}</p>
              <p class="text-sm text-stone-500">${formatINR(p.price)} each</p>
            </div>
            <p class="shrink-0 font-semibold">${formatINR(p.price * c.qty)}</p>
          </div>
          <div class="flex items-center justify-between">
            <div class="inline-flex items-center rounded-lg border border-stone-300">
              <button type="button" data-decrease="${esc(p.id)}" class="btn-icon h-8 w-8" aria-label="Decrease quantity of ${esc(p.name)}">${icon("minus", "w-4 h-4")}</button>
              <span class="min-w-[2rem] text-center text-sm font-medium">${Number(c.qty)}</span>
              <button type="button" data-increase="${esc(p.id)}" class="btn-icon h-8 w-8" aria-label="Increase quantity of ${esc(p.name)}">${icon("plus", "w-4 h-4")}</button>
            </div>
            <button type="button" data-remove-cart="${esc(p.id)}" class="btn-icon h-8 w-8" aria-label="Remove ${esc(p.name)} from cart">${icon("trash", "w-4 h-4")}</button>
          </div>
        </div>
      </div>`;
    }).join("");
  }
  renderCartSummary();
}

function renderCartSummary() {
  const { subtotal, discount, shipping, cod, total } = calculateTotal();
  const html = `
    <div class="flex justify-between text-sm text-stone-600"><dt>Subtotal</dt><dd>${formatINR(subtotal)}</dd></div>
    ${discount > 0 ? `<div class="flex justify-between text-sm text-emerald-700"><dt>Discount ${appliedCoupon ? "(" + esc(appliedCoupon) + ")" : ""}</dt><dd>-${formatINR(discount)}</dd></div>` : ""}
    <div class="flex justify-between text-sm text-stone-600"><dt>Shipping</dt><dd>${shipping === 0 ? "Free" : formatINR(shipping)}</dd></div>
    ${cod > 0 ? `<div class="flex justify-between text-sm text-stone-600"><dt>COD fee</dt><dd>${formatINR(cod)}</dd></div>` : ""}
    <div class="mt-1 flex justify-between border-t border-stone-200 pt-3 text-base font-semibold"><dt>Total</dt><dd>${formatINR(total)}</dd></div>`;
  document.querySelectorAll(".cart-summary-values").forEach((el) => (el.innerHTML = html));
  document.querySelectorAll(".cart-total-badge").forEach((el) => (el.textContent = formatINR(total)));
  document.querySelectorAll(".checkout-pay-amount").forEach((el) => (el.textContent = formatINR(total)));
}

async function applyCoupon() {
  const input = document.getElementById("coupon-input");
  const code  = (input?.value || "").trim().toUpperCase();
  const msgEl = document.getElementById("coupon-message");
  if (!code) { if (msgEl) msgEl.innerHTML = alertHTML("Please enter a coupon code.", "error"); return; }
  if (!COUPONS[code]) { if (msgEl) msgEl.innerHTML = alertHTML("Invalid coupon code.", "error"); return; }

  if (isLoggedIn()) {
    const result = await apiApplyCoupon(code);
    if (result) {
      appliedCoupon = code;
      saveJSON(STORAGE.coupon, appliedCoupon);
      if (msgEl) msgEl.innerHTML = alertHTML(`Coupon "${code}" applied! Discount: ${formatINR(result.discountAmount)}`, "success");
      renderCartSummary();
      toast("Coupon applied");
      return;
    }
    if (msgEl) msgEl.innerHTML = alertHTML(apiErrorMessage("Failed to apply coupon."), "error");
    return;
  }

  appliedCoupon = code;
  saveJSON(STORAGE.coupon, appliedCoupon);
  if (msgEl) msgEl.innerHTML = alertHTML(`Coupon "${code}" applied!`, "success");
  renderCartSummary();
  toast("Coupon applied");
}

/* ---------------------------------------------------------
   WISHLIST
--------------------------------------------------------- */
function renderWishlist() {
  const wrap = document.getElementById("wishlist-items");
  if (!wrap) return;
  const items = wishlist.map(findProduct).filter(Boolean);
  if (items.length === 0) {
    wrap.className = "";
    wrap.innerHTML = emptyStateHTML("Your wishlist is empty.", "Start adding products you love.", null) +
      `<div class="text-center -mt-6"><a href="shop.html" class="link text-sm">Explore products</a></div>`;
  } else {
    wrap.className = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5";
    wrap.innerHTML = items.map(productCardHTML).join("");
  }
}

function refreshPageGrids() {
  const activeTab = document.querySelector("#account-sidebar [data-tab].bg-stone-100")?.dataset.tab;
  if (activeTab === "wishlist") renderWishlist();
  if (activeTab === "cart")     renderCart();
}

/* ---------------------------------------------------------
   ORDERS
--------------------------------------------------------- */
/* Literal class strings per status, so the Tailwind compiler can see them */
const ORDER_BADGE_CLASSES = {
  PENDING:    "badge badge-warning",
  CONFIRMED:  "badge badge-accent",
  PROCESSING: "badge badge-accent",
  SHIPPED:    "badge badge-accent",
  "OUT FOR DELIVERY": "badge badge-accent",
  DELIVERED:  "badge badge-success",
  CANCELLED:  "badge badge-danger",
  FAILED:     "badge badge-danger",
};
function orderBadgeClass(status) {
  return ORDER_BADGE_CLASSES[String(status).toUpperCase()] || "badge";
}
function orderStatusLabel(status) {
  const t = String(status || "");
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

/* Unpaid online order whose payment is still expected */
function isAwaitingPayment(o) {
  return o.paymentMethod === "Online" && o.paymentStatus === "Pending" && o.orderStatus !== "CANCELLED";
}
function paymentWindowMinutes(o) {
  const t = Date.parse(o.paymentExpiresAt);
  return Number.isFinite(t) ? Math.ceil((t - Date.now()) / 60000) : 0;
}
/* Placed and not cancelled or failed: it can be tracked and has an invoice */
function hasTrackingAndInvoice(o) {
  return !isAwaitingPayment(o) && o.orderStatus !== "CANCELLED" && o.orderStatus !== "FAILED";
}
/* Plain-text payment label shared by the invoice and tracking views */
function paymentLabel(o) {
  if (o.paymentMethod === "Online") {
    if (o.paymentStatus === "Success") return "Paid online";
    if (o.paymentStatus === "Pending") return "Awaiting payment";
    return "Payment failed";
  }
  if (o.paymentMethod === "COD") return "Cash on Delivery";
  return String(o.paymentMethod || "");
}

function renderOrders() {
  const wrap = document.getElementById("orders-list");
  if (!wrap) return;
  if (orders.length === 0) {
    wrap.innerHTML = emptyStateHTML("No orders yet.", "Your order history will appear here.", null) +
      `<div class="text-center -mt-6"><a href="shop.html" class="link text-sm">Start shopping</a></div>`;
    return;
  }
  wrap.innerHTML = orders.map((o) => `
    <div class="card p-5">
      <div class="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div class="min-w-0">
          <p class="eyebrow">Order ID</p>
          <p class="break-all font-semibold">#${esc(o.orderId)}</p>
        </div>
        <p class="text-sm text-stone-500">${new Date(o.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}</p>
        ${isAwaitingPayment(o)
          ? `<span class="badge badge-warning">Awaiting payment</span>`
          : `<span class="${orderBadgeClass(o.orderStatus)}">${esc(orderStatusLabel(o.orderStatus))}</span>`}
        <p class="font-semibold">${formatINR(o.totalAmount)}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        ${o.products.map((p) => `
          <div class="flex items-center gap-2 rounded-lg bg-stone-50 px-3 py-1.5 text-xs text-stone-600">
            <span>${esc(p.name)}</span><span class="text-stone-500">Qty ${Number(p.qty)}</span>
          </div>`).join("")}
      </div>
      ${isAwaitingPayment(o) ? (() => {
        const mins = paymentWindowMinutes(o);
        return `<div class="mt-4 flex flex-wrap items-center gap-3">
          <span class="inline-flex items-center gap-1.5 text-sm text-stone-600">${icon("clock", "w-4 h-4")}${mins > 0 ? `Pay within ${Number(mins)} min` : "Payment window closed"}</span>
          ${mins > 0 ? `<button type="button" data-pay-now="${esc(o.orderId)}" class="btn btn-primary btn-sm">Pay now</button>` : ""}
        </div>`;
      })() : ""}
      ${o.orderStatus === "CANCELLED" && o.paymentMethod === "Online" && o.paymentStatus === "Failed" ? `
      <p class="mt-4 text-sm text-stone-500">Payment window expired</p>` : ""}
      ${hasTrackingAndInvoice(o) ? `
      <div class="mt-4 flex gap-4">
        <button type="button" data-view-tracking="${esc(o.orderId)}" class="link text-sm">Track order</button>
        <button type="button" data-view-invoice="${esc(o.orderId)}" class="link text-sm">View invoice</button>
      </div>` : ""}
    </div>`).join("");
}

/* ---------------------------------------------------------
   CHECKOUT
--------------------------------------------------------- */
function renderCheckoutSummary() {
  renderCartSummary();
  const wrap = document.getElementById("checkout-items-mini");
  if (!wrap) return;
  wrap.innerHTML = cart.map((c) => {
    const p = findProduct(c.id);
    if (!p) return "";
    return `<div class="flex justify-between gap-3 border-b border-stone-100 py-1.5 text-sm last:border-0">
      <span class="text-stone-600">${esc(p.name)} <span class="text-stone-500">Qty ${Number(c.qty)}</span></span>
      <span class="shrink-0 font-medium">${formatINR(p.price * c.qty)}</span>
    </div>`;
  }).join("");
}

function selectDelivery(type) {
  selectedDeliveryFee = type === "express" ? 99 : 0;
  document.querySelectorAll("[data-delivery-option]").forEach((el) => {
    const active = el.dataset.deliveryOption === type;
    el.classList.toggle("border-stone-900", active);
    el.classList.toggle("bg-stone-50",      active);
    el.classList.toggle("border-stone-200", !active);
    const dot = el.querySelector(".radio-dot");
    if (dot) {
      dot.classList.toggle("border-stone-900", active);
      dot.classList.toggle("bg-stone-900",     active);
      dot.classList.toggle("ring-2",           active);
      dot.classList.toggle("ring-inset",       active);
      dot.classList.toggle("ring-white",       active);
      dot.classList.toggle("border-stone-300", !active);
    }
  });
  renderCartSummary();
}

function validateCheckout() {
  const fields = ["fullname", "email", "phone", "address", "city", "state", "country", "pincode"];
  let valid = true;
  fields.forEach((f) => {
    const el = document.getElementById("ck-" + f);
    if (!el) return;
    const empty = !el.value.trim();
    el.classList.toggle("border-red-400", empty);
    if (empty) valid = false;
  });
  const emailEl = document.getElementById("ck-email");
  if (emailEl?.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailEl.value)) {
    emailEl.classList.add("border-red-400"); valid = false;
  }
  if (!valid) { toast("Please fill in all required fields.", "error"); return false; }

  /* Mirrors the server's checkout rules (country is client-only: it is never sent to the server) */
  const bad = (id, message) => {
    document.getElementById("ck-" + id)?.classList.add("border-red-400");
    toast(message, "error");
    return false;
  };
  const tooLong = ["fullname", "address", "city", "state", "country"].find((f) => (document.getElementById("ck-" + f)?.value.trim().length || 0) > 200);
  if (tooLong) return bad(tooLong, "Address fields must be at most 200 characters");
  if (!/^\d{6}$/.test(document.getElementById("ck-pincode")?.value.trim() ?? "")) return bad("pincode", "Pincode must be 6 digits");
  if (!/^[0-9+\-\s]{7,15}$/.test(document.getElementById("ck-phone")?.value.trim() ?? "")) return bad("phone", "Please enter a valid phone number");
  return true;
}

function selectPaymentMethod(method) {
  selectedPaymentMethod = method;
  document.querySelectorAll("[data-payment-option]").forEach((el) => {
    const active = el.dataset.paymentOption === method;
    const radio = el.querySelector('input[type="radio"]');
    if (radio) radio.checked = active;
  });
  document.querySelectorAll("[data-payment-panel]").forEach((el) => {
    el.classList.toggle("hidden", el.dataset.paymentPanel !== method);
  });
  renderCartSummary();
}

function validatePaymentMethod() {
  if (!selectedPaymentMethod) { toast("Please select a payment method.", "error"); return false; }
  return true;
}

/* Hide "Pay online" when the server has Razorpay disabled */
async function initPaymentOptions() {
  const cfg = await apiGetPaymentConfig();
  if (cfg && cfg.enabled) return;
  document.querySelector('[data-payment-option="online"]')?.classList.add("hidden");
  if (selectedPaymentMethod === "online") selectPaymentMethod("cod");
}

function clearLocalCart() {
  cart = []; appliedCoupon = null;
  saveJSON(STORAGE.cart, cart);
  saveJSON(STORAGE.coupon, null);
  updateCartCount();
}

async function showOrderSuccess(order) {
  await syncOrdersFromAPI();
  currentOrder = orders.find((o) => o.orderId === order._id) || orders[0] || null;
  clearLocalCart();
  document.getElementById("success-order-id").textContent = "#" + (order._id || "N/A");
  document.getElementById("success-amount").textContent = formatINR(order.totalPrice || 0);
  const delivery = new Date();
  delivery.setDate(delivery.getDate() + 4);
  document.getElementById("success-delivery").textContent = delivery.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
  showTab("success");
}

/* Shared by checkout and "Pay now": open Razorpay Checkout for an existing Online order */
async function payOrderOnline(order) {
  const orderId = order._id || order.orderId;
  const modal = document.getElementById("processing-modal");
  const closeModal = () => modal?.classList.add("hidden");
  const goOrders = async () => { await syncOrdersFromAPI(); showTab("orders"); };
  modal?.classList.remove("hidden");

  const rz = await apiCreateRazorpayOrder(orderId);
  if (!rz) {
    closeModal();
    toast(apiErrorMessage("Could not start payment"), "error");
    await goOrders();
    return;
  }
  try {
    await loadRazorpay();
  } catch (e) {
    closeModal();
    toast("Could not load the payment window. Please try again from Orders.", "error");
    await goOrders();
    return;
  }
  closeModal();

  const rzp = new Razorpay({
    key: rz.keyId,
    amount: rz.amount,
    currency: rz.currency,
    name: rz.name,
    description: "Order #" + String(orderId).slice(-8).toUpperCase(),
    order_id: rz.razorpayOrderId,
    prefill: rz.prefill,
    theme: { color: "#1c1917" },
    handler: async (r) => {
      modal?.classList.remove("hidden");
      const paid = await apiVerifyRazorpay(orderId, r);
      const status = lastApiStatus;
      const message = apiErrorMessage("Payment could not be confirmed");
      closeModal();
      if (paid && status === 200) { await showOrderSuccess(paid); return; }
      if (paid) { toast("Payment processing. We'll confirm shortly.", "info"); await goOrders(); return; }
      toast(message, "error");
      await goOrders();
    },
    modal: {
      ondismiss: async () => {
        toast("Payment not completed. You can retry from Orders.", "info");
        await goOrders();
      },
    },
  });
  rzp.on("payment.failed", (e) => toast(e?.error?.description || "Payment failed. Please try again.", "error"));
  rzp.open();
}

async function processPayment() {
  if (!validateCheckout()) { showTab("checkout"); return; }
  if (!validatePaymentMethod()) return;
  const modal = document.getElementById("processing-modal");
  if (modal) modal.classList.remove("hidden");

  const apiPaymentMethod = selectedPaymentMethod === "online" ? "Online" : "COD";

  if (isLoggedIn()) {
    try {
      const shippingAddress = {
        name:    document.getElementById("ck-fullname")?.value.trim(),
        phone:   document.getElementById("ck-phone")?.value.trim(),
        street:  document.getElementById("ck-address")?.value.trim(),
        city:    document.getElementById("ck-city")?.value.trim(),
        state:   document.getElementById("ck-state")?.value.trim(),
        pincode: document.getElementById("ck-pincode")?.value.trim(),
      };

      console.log("[Payment] Creating order...", { shippingAddress, paymentMethod: apiPaymentMethod });
      const orderResult = await apiCreateOrder(shippingAddress, apiPaymentMethod);
      console.log("[Payment] Order created:", orderResult);

      if (!orderResult || orderResult.message) {
        const errMsg = orderResult?.message || apiErrorMessage("Order creation failed");
        console.error("[Payment] Order failed:", errMsg);
        if (modal) modal.classList.add("hidden");
        if (errMsg === "Cart is empty") {
          /* The page showed a stale local cart; reload the real one instead of failing on every retry */
          await syncCartFromAPI();
          toast("Your cart was out of date and has been refreshed. Please review it and try again.", "error");
          showTab("cart");
          return;
        }
        toast("Order failed: " + errMsg, "error");
        return;
      }

      if (apiPaymentMethod === "Online") {
        /* The server moved the cart into the order; the payment can be retried from Orders */
        clearLocalCart();
        await payOrderOnline(orderResult);
        return;
      }

      const paymentResult = await apiCreatePayment(orderResult._id, apiPaymentMethod, {});
      if (!paymentResult || paymentResult.message) {
        console.warn("[Payment] Payment record save failed (order still created):", paymentResult?.message);
      }

      if (modal) modal.classList.add("hidden");
      await showOrderSuccess(orderResult);
      return;
    } catch (e) {
      console.error("[Payment] Backend error:", e.message);
      if (modal) modal.classList.add("hidden");
      toast("Payment failed: " + e.message, "error");
      return;
    }
  }

  console.warn("[Payment] Not logged in — saving to localStorage only");
  toast("Please login to save order to database", "error");
  if (modal) modal.classList.add("hidden");
  showTab("login");
}

function generateOrderId() {
  const now = new Date();
  return `BS${now.getFullYear()}${String(now.getMonth()+1).padStart(2,"0")}${String(now.getDate()).padStart(2,"0")}${String(Math.floor(Math.random()*900)+100)}`;
}

function saveOrder(status) {
  const { subtotal, discount, shipping, cod, total } = calculateTotal();
  const order = {
    orderId: generateOrderId(),
    products: cart.map((c) => ({ id: c.id, qty: c.qty, name: findProduct(c.id)?.name, price: findProduct(c.id)?.price })),
    customer: {
      name:    document.getElementById("ck-fullname")?.value,
      email:   document.getElementById("ck-email")?.value,
      phone:   document.getElementById("ck-phone")?.value,
      address: document.getElementById("ck-address")?.value,
      city:    document.getElementById("ck-city")?.value,
      state:   document.getElementById("ck-state")?.value,
      country: document.getElementById("ck-country")?.value,
      pincode: document.getElementById("ck-pincode")?.value,
    },
    subtotal, discount, shipping, cod, totalAmount: total,
    paymentMethod: selectedPaymentMethod,
    paymentStatus: status,
    orderStatus: status === "SUCCESS" ? "CONFIRMED" : "FAILED",
    createdAt: new Date().toISOString(),
  };
  orders.unshift(order);
  saveJSON(STORAGE.orders, orders);
  return order;
}

function showPaymentSuccess() {
  currentOrder = saveOrder("SUCCESS");
  document.getElementById("success-order-id").textContent  = "#" + currentOrder.orderId;
  document.getElementById("success-amount").textContent     = formatINR(currentOrder.totalAmount);
  const delivery = new Date();
  delivery.setDate(delivery.getDate() + 4);
  document.getElementById("success-delivery").textContent  = delivery.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
  cart = []; appliedCoupon = null;
  saveJSON(STORAGE.cart, cart);
  saveJSON(STORAGE.coupon, null);
  updateCartCount();
  showTab("success");
}
function showPaymentFailed() {
  showTab("failed");
}

/* ---------------------------------------------------------
   ORDER TRACKING
--------------------------------------------------------- */
/* Server order statuses in delivery order, with their timeline labels */
const TRACKING_STAGES = [
  ["PENDING",          "Order placed"],
  ["CONFIRMED",        "Confirmed"],
  ["PROCESSING",       "Processing"],
  ["SHIPPED",          "Shipped"],
  ["OUT FOR DELIVERY", "Out for delivery"],
  ["DELIVERED",        "Delivered"],
];

function renderTracking(orderId) {
  const order = orderId ? orders.find((o) => o.orderId === orderId) : (currentOrder || orders[0]);
  const wrap  = document.getElementById("tracking-content");
  if (!wrap) return;
  if (!order) { wrap.innerHTML = emptyStateHTML("No orders yet.", "Place an order to track it here.", null); return; }
  const stages = TRACKING_STAGES.map(([, label]) => label);
  const currentIndex = Math.max(0, TRACKING_STAGES.findIndex(([status]) => status === order.orderStatus));
  const header = `
    <div class="card mb-6 p-6">
      <p class="text-sm text-stone-500">Order ID</p>
      <p class="break-all text-lg font-semibold">#${esc(order.orderId)}</p>
      <p class="mt-2 text-sm text-stone-500">Payment: <span class="font-medium text-stone-900">${esc(paymentLabel(order))}</span></p>
    </div>`;
  if (!hasTrackingAndInvoice(order)) {
    wrap.innerHTML = header + `<div class="card p-6 text-sm text-stone-600">${
      isAwaitingPayment(order) ? "Tracking starts once the payment is received."
      : order.orderStatus === "FAILED" ? "Payment for this order failed." : "This order was cancelled."}</div>`;
    return;
  }
  wrap.innerHTML = header + `
    <div class="card overflow-x-auto p-6 sm:p-8">
      <div class="relative flex min-w-[560px] items-start justify-between">
        <div class="absolute left-0 right-0 top-4 h-1 bg-stone-100"></div>
        <div class="absolute left-0 top-4 h-1 bg-stone-900" style="width:${(currentIndex / (stages.length - 1)) * 100}%"></div>
        ${stages.map((s, i) => `
          <div class="relative z-10 flex flex-1 flex-col items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${i <= currentIndex ? "bg-stone-900 text-white" : "bg-stone-200 text-stone-500"}">${i <= currentIndex ? icon("check", "w-4 h-4") : i + 1}</div>
            <p class="max-w-[70px] text-center text-[11px] font-medium ${i <= currentIndex ? "text-stone-900" : "text-stone-500"}">${s}</p>
          </div>`).join("")}
      </div>
    </div>`;
}

/* ---------------------------------------------------------
   INVOICE
--------------------------------------------------------- */
function renderInvoice(orderId) {
  const order = orderId ? orders.find((o) => o.orderId === orderId) : (currentOrder || orders[0]);
  const wrap  = document.getElementById("invoice-content");
  if (!wrap) return;
  if (!order) { wrap.innerHTML = emptyStateHTML("No orders yet.", "Your invoice will appear after checkout.", null); return; }
  wrap.innerHTML = `
    <div class="flex justify-between items-start mb-8">
      <div>
        <p class="text-2xl font-semibold text-stone-900">BlueShell</p>
        <p class="text-xs text-stone-500 mt-1">www.blueshell.example, support@blueshell.example</p>
      </div>
      <div class="text-right">
        <p class="text-sm font-semibold text-stone-900">Invoice</p>
        <p class="text-xs text-stone-500">Order #${esc(order.orderId)}</p>
        <p class="text-xs text-stone-500">${new Date(order.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}</p>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-6 mb-8 text-sm">
      <div>
        <p class="eyebrow mb-1">Billed To</p>
        <p class="font-medium text-stone-900">${esc(order.customer.name)}</p>
        <p class="text-stone-500">${esc(order.customer.address)}, ${esc(order.customer.city)}</p>
        <p class="text-stone-500">${esc(order.customer.state)}, ${esc(order.customer.country)} - ${esc(order.customer.pincode)}</p>
        <p class="text-stone-500">${esc(order.customer.email)}, ${esc(order.customer.phone)}</p>
      </div>
      <div class="text-right">
        <p class="eyebrow mb-1">Payment</p>
        <p class="font-medium text-stone-900">${esc(paymentLabel(order))}</p>
        ${order.paymentMethod === "Online" || order.paymentMethod === "COD" ? "" : `<p class="text-emerald-700 font-medium">${esc(order.paymentStatus)}</p>`}
      </div>
    </div>
    <table class="w-full text-sm mb-6">
      <thead><tr class="border-b border-stone-200 text-stone-500 text-xs uppercase">
        <th class="text-left py-2">Product</th><th class="text-center py-2">Qty</th><th class="text-right py-2">Price</th><th class="text-right py-2">Total</th>
      </tr></thead>
      <tbody>
        ${order.products.map((p) => `<tr class="border-b border-stone-100">
          <td class="py-2 text-stone-800">${esc(p.name)}</td>
          <td class="py-2 text-center text-stone-600">${Number(p.qty)}</td>
          <td class="py-2 text-right text-stone-600">${formatINR(p.price)}</td>
          <td class="py-2 text-right font-medium text-stone-900">${formatINR(p.price * p.qty)}</td>
        </tr>`).join("")}
      </tbody>
    </table>
    <div class="flex justify-end">
      <div class="w-64 space-y-1.5 text-sm">
        <div class="flex justify-between text-stone-600"><span>Subtotal</span><span>${formatINR(order.subtotal)}</span></div>
        <div class="flex justify-between text-stone-600"><span>Discount</span><span>-${formatINR(order.discount)}</span></div>
        <div class="flex justify-between text-stone-600"><span>Shipping</span><span>${order.shipping === 0 ? "Free" : formatINR(order.shipping)}</span></div>
        ${order.cod ? `<div class="flex justify-between text-stone-600"><span>COD Fee</span><span>${formatINR(order.cod)}</span></div>` : ""}
        <div class="flex justify-between font-bold text-stone-900 border-t border-stone-200 pt-2"><span>Total</span><span>${formatINR(order.totalAmount)}</span></div>
      </div>
    </div>`;
}

/* ---------------------------------------------------------
   LOGIN / REGISTER
--------------------------------------------------------- */
function updateSidebarAuth() {
  const loggedIn = isLoggedIn();
  const sidebar  = document.getElementById("account-sidebar");
  const layout   = document.getElementById("account-layout");
  if (sidebar) sidebar.classList.toggle("hidden", !loggedIn);
  if (layout)  layout.classList.toggle("lg:grid-cols-[15rem_1fr]", loggedIn);
}

async function handleLogin(e) {
  e.preventDefault();
  const email    = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const msgEl    = document.getElementById("login-message");
  const btn      = document.getElementById("login-btn");

  if (!email || !password) { msgEl.innerHTML = alertHTML("Please fill in all fields.", "error"); return; }

  btn.disabled = true;
  btn.textContent = "Signing in...";
  const data = await apiLogin(email, password);
  btn.disabled = false;
  btn.textContent = "Sign in";

  if (!data) { msgEl.innerHTML = alertHTML(apiErrorMessage("Login failed. Please try again."), "error"); return; }
  if (!data.user) { msgEl.innerHTML = alertHTML(data.message || "Invalid email or password", "error"); return; }

  /* Session token + user saved by apiLogin() */
  toast("Signed in successfully!");
  renderUserChip();
  await mergeGuestCartIntoAccount();
  await syncCartFromAPI();
  await syncOrdersFromAPI();
  await syncWishlistFromAPI();
  updateSidebarAuth();

  /* Admins land straight on the admin dashboard */
  if (currentUser()?.role === "admin") {
    window.location.href = "admin-dashboard.html";
    return;
  }
  loadProfile();
  showTab("cart");
}

async function handleRegister(e) {
  e.preventDefault();
  const name     = document.getElementById("register-name").value.trim();
  const email    = document.getElementById("register-email").value.trim();
  const password = document.getElementById("register-password").value;
  const msgEl    = document.getElementById("register-message");
  const btn      = document.getElementById("register-btn");

  if (!name || !email || !password) { msgEl.innerHTML = alertHTML("Please fill in all fields.", "error"); return; }
  if (password.length < 6) { msgEl.innerHTML = alertHTML("Password must be at least 6 characters.", "error"); return; }

  btn.disabled = true;
  btn.textContent = "Creating account...";
  const data = await apiRegister(name, email, password);
  btn.disabled = false;
  btn.textContent = "Create account";

  if (!data) { msgEl.innerHTML = alertHTML(apiErrorMessage("Registration failed. Please try again."), "error"); return; }
  if (!data.user) { msgEl.innerHTML = alertHTML(data.message || "Registration failed", "error"); return; }

  /* Session token + user saved by apiRegister() */
  toast("Account created! Welcome to BlueShell.");
  renderUserChip();
  await mergeGuestCartIntoAccount();
  await syncCartFromAPI();
  await syncWishlistFromAPI();
  updateSidebarAuth();
  loadProfile();
  showTab("cart");
}

/* Called by apiFetch when the server rejects the stored token */
function onSessionExpired() {
  toast("Your session has expired. Please sign in again.", "error");
  showTab("login");
}

function handleLogout() {
  apiLogout(); /* clears the session and the user's cart, wishlist, orders and coupon */
  renderUserChip();
  updateSidebarAuth();
  toast("Logged out", "info");
  showTab("login");
}

/* ---------------------------------------------------------
   PROFILE
--------------------------------------------------------- */
async function loadProfile() {
  if (!isLoggedIn()) return;
  const data = await apiGetProfile();
  if (!data) return;
  document.getElementById("pf-name").value    = data.name || "";
  document.getElementById("pf-email").value   = data.email || "";
  document.getElementById("pf-phone").value   = data.phone || "";
  document.getElementById("pf-city").value    = data.address?.city || "";
  document.getElementById("pf-state").value   = data.address?.state || "";
  document.getElementById("pf-pincode").value = data.address?.pincode || "";
  document.getElementById("profile-display-name").textContent = data.name || "BlueShell Member";
  document.getElementById("profile-display-email").textContent = data.email || "";
  const initials = (data.name || "BS").split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  document.getElementById("profile-avatar").textContent = initials;
}

async function saveProfile() {
  const msgEl = document.getElementById("profile-message");
  const data = await apiUpdateProfile({
    name:    document.getElementById("pf-name").value.trim(),
    phone:   document.getElementById("pf-phone").value.trim(),
    address: {
      street:  "",
      city:    document.getElementById("pf-city").value.trim(),
      state:   document.getElementById("pf-state").value.trim(),
      pincode: document.getElementById("pf-pincode").value.trim(),
    },
  });
  if (data) {
    msgEl.innerHTML = alertHTML("Profile updated!", "success");
    loadProfile();
  } else {
    msgEl.innerHTML = alertHTML(apiErrorMessage("Failed to update profile."), "error");
  }
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncOrdersFromAPI();
  await syncWishlistFromAPI();

  initSharedEvents();
  renderStaticIcons();
  updateSidebarAuth();
  showTab(readHashTab());
  initPaymentOptions();
  /* Links to account.html#cart (header icons, "Go to cart") only change the hash
     when we are already on this page, so switch tabs on hashchange too. */
  window.addEventListener("hashchange", () => showTab(readHashTab()));

  document.body.addEventListener("click", async (e) => {
    // sidebar tab nav
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) { showTab(tabBtn.dataset.tab); return; }

    // logout
    if (e.target.closest("#logout-btn")) { handleLogout(); return; }

    // show register / show login toggle
    if (e.target.closest("#show-register")) {
      document.getElementById("login-form-wrap").classList.add("hidden");
      document.getElementById("register-form-wrap").classList.remove("hidden");
      return;
    }
    if (e.target.closest("#show-login")) {
      document.getElementById("register-form-wrap").classList.add("hidden");
      document.getElementById("login-form-wrap").classList.remove("hidden");
      return;
    }

    // save profile
    if (e.target.closest("#save-profile-btn")) { saveProfile(); return; }

    // cart quantity
    const decBtn = e.target.closest("[data-decrease]");
    if (decBtn) { await decreaseQuantity(decBtn.dataset.decrease); renderCart(); return; }
    const incBtn = e.target.closest("[data-increase]");
    if (incBtn) { await increaseQuantity(incBtn.dataset.increase); renderCart(); return; }
    const remBtn = e.target.closest("[data-remove-cart]");
    if (remBtn) { await removeFromCart(remBtn.dataset.removeCart); renderCart(); return; }

    // checkout proceed
    if (e.target.closest("#proceed-to-checkout-btn")) { showTab("checkout"); return; }

    // coupon
    if (e.target.closest("#apply-coupon-btn")) { applyCoupon(); return; }

    // delivery option
    const delivOpt = e.target.closest("[data-delivery-option]");
    if (delivOpt) { selectDelivery(delivOpt.dataset.deliveryOption); return; }

    // payment option
    const payOpt = e.target.closest("[data-payment-option]");
    if (payOpt) { selectPaymentMethod(payOpt.dataset.paymentOption); return; }

    // pay now (checkout)
    if (e.target.closest("#pay-now-btn")) { processPayment(); return; }

    // pay now (unpaid online order in Orders)
    const payNowBtn = e.target.closest("[data-pay-now]");
    if (payNowBtn) {
      const ord = orders.find((o) => o.orderId === payNowBtn.dataset.payNow);
      if (ord && !payNowBtn.disabled) {
        payNowBtn.disabled = true;
        await payOrderOnline(ord);
      }
      return;
    }

    // retry / change payment
    if (e.target.closest("#retry-payment-btn") || e.target.closest("#change-payment-btn")) { showTab("checkout"); return; }

    // track order from orders list
    const trackBtn = e.target.closest("[data-view-tracking]");
    if (trackBtn) {
      const ord = orders.find((o) => o.orderId === trackBtn.dataset.viewTracking);
      if (ord) currentOrder = ord;
      showTab("tracking");
      return;
    }

    // view invoice from orders list
    const invBtn = e.target.closest("[data-view-invoice]");
    if (invBtn) {
      const ord = orders.find((o) => o.orderId === invBtn.dataset.viewInvoice);
      if (ord) currentOrder = ord;
      showTab("invoice");
      return;
    }

    // print invoice
    if (e.target.closest("#print-invoice-btn") || e.target.closest("#print-invoice-btn-2")) {
      showTab("invoice");
      setTimeout(() => window.print(), 200);
      return;
    }

    // continue shopping from success
    if (e.target.closest("[data-goto-shop]")) { window.location.href = "shop.html"; return; }
  });

  // Login form submit
  const loginForm = document.getElementById("login-form");
  if (loginForm) loginForm.addEventListener("submit", handleLogin);

  // Register form submit
  const registerForm = document.getElementById("register-form");
  if (registerForm) registerForm.addEventListener("submit", handleRegister);
});
