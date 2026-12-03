/* =============================================================
   new-arrivals.js — New Arrivals page logic
============================================================= */

let newArrivalFilter = "All";
let naPage = 1;
const NA_PER_PAGE = 8;

function getNewArrivalsFiltered() {
  let list = products.slice().reverse(); // newest last, so reversed gives newest first
  if (newArrivalFilter !== "All") list = list.filter((p) => p.category === newArrivalFilter);
  return list;
}

function renderNewArrivals() {
  const list = getNewArrivalsFiltered();
  const totalPages = Math.max(1, Math.ceil(list.length / NA_PER_PAGE));
  if (naPage > totalPages) naPage = totalPages;

  const start = (naPage - 1) * NA_PER_PAGE;
  const items = list.slice(start, start + NA_PER_PAGE);

  const countEl = document.getElementById("na-product-count");
  if (countEl) countEl.textContent = `${list.length} products`;

  const grid = document.getElementById("newarrivals-grid");
  if (!grid) return;
  grid.innerHTML = items.length
    ? items.map(productCardHTML).join("")
    : emptyStateHTML("No products found.", "Try a different filter.", null);

  // Pagination
  const pag = document.getElementById("na-pagination");
  if (!pag) return;
  if (totalPages <= 1) { pag.innerHTML = ""; return; }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button type="button" data-na-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      naPage === i ? "bg-stone-900 text-white" : "bg-white border border-stone-200 text-stone-700 hover:border-stone-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

function refreshPageGrids() {
  renderNewArrivals();
}

document.addEventListener("DOMContentLoaded", async () => {
  const naGrid = document.getElementById("newarrivals-grid");
  if (naGrid) naGrid.innerHTML = skeletonGrid(8);

  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  renderNewArrivals();
  initSharedEvents();

  document.body.addEventListener("click", (e) => {
    // filter buttons
    const filterBtn = e.target.closest("[data-arrival-filter]");
    if (filterBtn) {
      newArrivalFilter = filterBtn.dataset.arrivalFilter;
      naPage = 1;
      document.querySelectorAll("[data-arrival-filter]").forEach((b) => {
        const active = b === filterBtn;
        b.classList.toggle("bg-stone-900",     active);
        b.classList.toggle("border-stone-900", active);
        b.classList.toggle("text-white",       active);
        b.classList.toggle("bg-white",         !active);
        b.classList.toggle("border-stone-200", !active);
        b.classList.toggle("text-stone-700",   !active);
      });
      renderNewArrivals();
      return;
    }

    // pagination
    const pageBtn = e.target.closest("[data-na-page]");
    if (pageBtn) {
      naPage = Number(pageBtn.dataset.naPage);
      renderNewArrivals();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});
