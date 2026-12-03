/* =============================================================
   deals.js — Deals / Flash Sale page logic
============================================================= */

/* ---------------------------------------------------------
   FLASH SALE COUNTDOWN
--------------------------------------------------------- */
function initFlashSale() {
  let remaining = 2 * 86400 + 15 * 3600 + 42 * 60 + 18;
  const el = document.getElementById("flash-countdown");
  if (!el) return;

  function tick() {
    if (remaining <= 0) {
      el.innerHTML = `<span class="text-lg font-bold text-white">Sale Ended</span>`;
      clearInterval(timer);
      return;
    }
    remaining--;
    const d = Math.floor(remaining / 86400);
    const h = Math.floor((remaining % 86400) / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    const s = remaining % 60;
    const seg = (val, label) => `
      <div class="bg-white/10 rounded-xl px-4 py-3 text-center min-w-[70px]">
        <p class="text-xl font-bold text-white tabular-nums">${String(val).padStart(2, "0")}</p>
        <p class="text-[10px] uppercase tracking-wide text-blue-100">${label}</p>
      </div>`;
    el.innerHTML = seg(d, "Days") + seg(h, "Hours") + seg(m, "Minutes") + seg(s, "Seconds");
  }
  tick();
  const timer = setInterval(tick, 1000);
}

/* ---------------------------------------------------------
   DEALS DATA — products sorted by discount
--------------------------------------------------------- */
function getDeals() {
  return products.slice().sort((a, b) => b.discount - a.discount);
}

/* ---------------------------------------------------------
   RENDER: HERO DEAL CARDS (top 3 biggest discounts)
--------------------------------------------------------- */
function renderHeroDeals() {
  const wrap = document.getElementById("hero-deals");
  if (!wrap) return;
  const top3 = getDeals().slice(0, 3);
  wrap.innerHTML = top3
    .map(
      (p) => `
    <div class="group relative bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-xl transition overflow-hidden flex flex-col">
      <div class="relative aspect-square overflow-hidden bg-slate-50 cursor-pointer" data-open-quickview="${esc(p.id)}">
        <img src="${safeUrl(productImage(p.image))}" alt="${esc(p.name)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105"/>
        <span class="absolute top-3 right-3 bg-red-500 text-white text-xs font-bold px-2 py-1 rounded-full">-${Number(p.discount)}%</span>
        ${p.badge ? `<span class="absolute top-3 left-3 bg-amber-500 text-white text-[11px] font-semibold px-2 py-1 rounded-full">${esc(p.badge)}</span>` : ""}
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
          <span class="text-xs font-semibold text-emerald-600">Save ${formatINR(p.oldPrice - p.price)}</span>
        </div>
        <button data-add-cart="${esc(p.id)}" class="mt-3 w-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-semibold py-2.5 rounded-lg transition">Add to Cart</button>
      </div>
    </div>`
    )
    .join("");
}

/* ---------------------------------------------------------
   RENDER: ALL DEALS GRID (discount >= threshold)
--------------------------------------------------------- */
let dealsPage = 1;
const DEALS_PER_PAGE = 8;
let dealsMinDiscount = 18;

function renderDealsGrid() {
  const list = getDeals().filter((p) => p.discount >= dealsMinDiscount);
  const totalPages = Math.max(1, Math.ceil(list.length / DEALS_PER_PAGE));
  if (dealsPage > totalPages) dealsPage = totalPages;

  const start = (dealsPage - 1) * DEALS_PER_PAGE;
  const items = list.slice(start, start + DEALS_PER_PAGE);

  const countEl = document.getElementById("deals-count");
  if (countEl) countEl.textContent = `${list.length} deals`;

  const grid = document.getElementById("deals-grid");
  if (!grid) return;
  grid.innerHTML = items.length
    ? items.map(productCardHTML).join("")
    : emptyStateHTML("No deals found.", "Check back soon for new offers.", null);

  // Pagination
  const pag = document.getElementById("deals-pagination");
  if (!pag) return;
  if (totalPages <= 1) { pag.innerHTML = ""; return; }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button data-deals-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      dealsPage === i ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-blue-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

/* ---------------------------------------------------------
   RENDER: COUPON CODES SECTION
--------------------------------------------------------- */
function renderCoupons() {
  const wrap = document.getElementById("coupons-section");
  if (!wrap) return;
  const coupons = [
    { code: "BLUESHELL10", label: "10% OFF",    desc: "10% off on your entire order",        color: "bg-blue-50 border-blue-200" },
    { code: "WELCOME20",   label: "20% OFF",    desc: "20% off — welcome gift for new users", color: "bg-emerald-50 border-emerald-200" },
    { code: "SAVE500",     label: "₹500 OFF",   desc: "Flat ₹500 off on orders above ₹2000", color: "bg-amber-50 border-amber-200" },
  ];
  wrap.innerHTML = coupons
    .map(
      (c) => `
    <div class="relative ${c.color} border-2 border-dashed rounded-2xl p-5 flex items-center justify-between gap-4">
      <div>
        <p class="text-xs text-slate-500 font-medium mb-0.5">Use code</p>
        <p class="font-display font-bold text-xl text-slate-900 tracking-widest">${c.code}</p>
        <p class="text-xs text-slate-500 mt-1">${c.desc}</p>
      </div>
      <div class="text-right">
        <span class="inline-block px-3 py-1.5 bg-white rounded-xl font-bold text-slate-900 text-sm shadow-sm">${c.label}</span>
        <div class="mt-2">
          <button data-copy-coupon="${c.code}" class="text-xs font-semibold text-blue-600 hover:underline">Copy code</button>
        </div>
      </div>
    </div>`
    )
    .join("");
}

function refreshPageGrids() {
  renderDealsGrid();
  renderHeroDeals();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  initFlashSale();
  renderHeroDeals();
  renderDealsGrid();
  renderCoupons();
  initSharedEvents();

  document.body.addEventListener("click", (e) => {
    // pagination
    const pageBtn = e.target.closest("[data-deals-page]");
    if (pageBtn) {
      dealsPage = Number(pageBtn.dataset.dealsPage);
      renderDealsGrid();
      window.scrollTo({ top: document.getElementById("all-deals-section")?.offsetTop - 80 || 0, behavior: "smooth" });
      return;
    }

    // discount filter tabs
    const discountBtn = e.target.closest("[data-min-discount]");
    if (discountBtn) {
      dealsMinDiscount = Number(discountBtn.dataset.minDiscount);
      dealsPage = 1;
      document.querySelectorAll("[data-min-discount]").forEach((b) => {
        const active = b === discountBtn;
        b.classList.toggle("bg-blue-600",      active);
        b.classList.toggle("text-white",       active);
        b.classList.toggle("bg-white",         !active);
        b.classList.toggle("text-slate-600",   !active);
        b.classList.toggle("border",           !active);
        b.classList.toggle("border-slate-200", !active);
      });
      renderDealsGrid();
      return;
    }

    // copy coupon code
    const copyBtn = e.target.closest("[data-copy-coupon]");
    if (copyBtn) {
      const code = copyBtn.dataset.copyCoupon;
      navigator.clipboard.writeText(code).then(() => toast(`Copied: ${code}`)).catch(() => toast(`Code: ${code}`));
      return;
    }
  });
});
