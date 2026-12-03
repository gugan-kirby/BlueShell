/* =============================================================
   best-sellers.js — Best Sellers page logic
============================================================= */

let bsFilter = "All";
let bsPage   = 1;
const BS_PER_PAGE = 8;

function getBestSellers() {
  let list = products.slice().sort((a, b) => (b.rating * b.reviews) - (a.rating * a.reviews));
  if (bsFilter !== "All") list = list.filter((p) => p.category === bsFilter);
  return list;
}

function renderBestSellers() {
  const list = getBestSellers();
  const totalPages = Math.max(1, Math.ceil(list.length / BS_PER_PAGE));
  if (bsPage > totalPages) bsPage = totalPages;

  const start = (bsPage - 1) * BS_PER_PAGE;
  const items = list.slice(start, start + BS_PER_PAGE);

  const countEl = document.getElementById("bs-product-count");
  if (countEl) countEl.textContent = `${list.length} products`;

  const grid = document.getElementById("bestsellers-grid");
  if (!grid) return;
  grid.innerHTML = items.length
    ? items.map(productCardHTML).join("")
    : emptyStateHTML("No products found.", "Try a different filter.", null);

  // Pagination
  const pag = document.getElementById("bs-pagination");
  if (!pag) return;
  if (totalPages <= 1) { pag.innerHTML = ""; return; }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button data-bs-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      bsPage === i ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-blue-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

function renderTopPicksBanner() {
  const wrap = document.getElementById("top-pick-banner");
  if (!wrap) return;
  // Top ranked product
  const top = products.slice().sort((a, b) => (b.rating * b.reviews) - (a.rating * a.reviews))[0];
  wrap.innerHTML = `
    <div class="flex flex-col sm:flex-row items-center gap-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div class="w-28 h-28 rounded-xl overflow-hidden bg-slate-50 shrink-0">
        <img src="${safeUrl(productImage(top.image))}" class="w-full h-full object-cover" alt="${esc(top.name)}"/>
      </div>
      <div class="flex-1 text-center sm:text-left">
        <span class="inline-block px-2 py-0.5 bg-amber-100 text-amber-700 text-xs font-semibold rounded-full mb-2">🏆 #1 Best Seller</span>
        <h3 class="font-display font-bold text-lg text-slate-900">${esc(top.name)}</h3>
        <div class="flex items-center gap-1 text-amber-500 text-sm justify-center sm:justify-start mt-1">
          <span>${starString(top.rating)}</span>
          <span class="text-slate-400 text-xs">${Number(top.rating)} · ${Number(top.reviews)} reviews</span>
        </div>
        <p class="text-base font-bold text-slate-900 mt-1">${formatINR(top.price)}</p>
      </div>
      <button data-add-cart="${esc(top.id)}" class="shrink-0 bg-slate-900 hover:bg-blue-600 text-white text-sm font-semibold px-6 py-3 rounded-xl transition">Add to Cart</button>
    </div>`;
}

function refreshPageGrids() {
  renderBestSellers();
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  renderTopPicksBanner();
  renderBestSellers();
  initSharedEvents();

  document.body.addEventListener("click", (e) => {
    // filter tabs
    const filterBtn = e.target.closest("[data-bs-filter]");
    if (filterBtn) {
      bsFilter = filterBtn.dataset.bsFilter;
      bsPage = 1;
      document.querySelectorAll("[data-bs-filter]").forEach((b) => {
        const active = b === filterBtn;
        b.classList.toggle("bg-blue-600",      active);
        b.classList.toggle("text-white",       active);
        b.classList.toggle("bg-white",         !active);
        b.classList.toggle("text-slate-600",   !active);
        b.classList.toggle("border",           !active);
        b.classList.toggle("border-slate-200", !active);
      });
      renderBestSellers();
      return;
    }

    // pagination
    const pageBtn = e.target.closest("[data-bs-page]");
    if (pageBtn) {
      bsPage = Number(pageBtn.dataset.bsPage);
      renderBestSellers();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});
