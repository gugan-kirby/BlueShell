/* =============================================================
   deals.js — Deals / Flash Sale page logic
============================================================= */

/* ---------------------------------------------------------
   DEALS DATA — products sorted by discount
--------------------------------------------------------- */
function getDeals() {
  return products.slice().sort((a, b) => b.discount - a.discount);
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
    html += `<button type="button" data-deals-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      dealsPage === i ? "bg-stone-900 text-white" : "bg-white border border-stone-200 text-stone-700 hover:border-stone-400"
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
    { code: "BLUESHELL10", label: "10% off",  desc: "10% off your entire order" },
    { code: "WELCOME20",   label: "20% off",  desc: "20% off, a welcome gift for new customers" },
    { code: "SAVE500",     label: "\u20b9500 off", desc: "Flat \u20b9500 off on orders above \u20b92000" },
  ];
  wrap.innerHTML = coupons
    .map(
      (c) => `
    <div class="card flex flex-col gap-4 p-5">
      <div>
        <p class="text-sm font-semibold text-stone-900">${esc(c.label)}</p>
        <p class="mt-1 text-sm text-stone-500">${esc(c.desc)}</p>
      </div>
      <div class="mt-auto flex items-center justify-between gap-3">
        <code class="rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 font-mono text-sm font-medium tracking-wider text-stone-900">${esc(c.code)}</code>
        <button type="button" data-copy-coupon="${esc(c.code)}" class="btn btn-secondary btn-sm">Copy</button>
      </div>
    </div>`
    )
    .join("");
}

function refreshPageGrids() {
  renderDealsGrid();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  const dealsGridEl = document.getElementById("deals-grid");
  if (dealsGridEl) dealsGridEl.innerHTML = skeletonGrid(8);

  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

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
        b.classList.toggle("bg-stone-900",     active);
        b.classList.toggle("border-stone-900", active);
        b.classList.toggle("text-white",       active);
        b.classList.toggle("bg-white",         !active);
        b.classList.toggle("border-stone-200", !active);
        b.classList.toggle("text-stone-700",   !active);
      });
      renderDealsGrid();
      return;
    }

    // copy coupon code
    const copyBtn = e.target.closest("[data-copy-coupon]");
    if (copyBtn) {
      const code = copyBtn.dataset.copyCoupon;
      navigator.clipboard.writeText(code).then(() => toast(`Copied: ${code}`)).catch(() => toast(`Code: ${code}`));
      copyBtn.textContent = "Copied";
      setTimeout(() => { copyBtn.textContent = "Copy"; }, 1500);
      return;
    }
  });
});
