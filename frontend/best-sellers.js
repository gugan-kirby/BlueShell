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
    html += `<button type="button" data-bs-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      bsPage === i ? "bg-stone-900 text-white" : "bg-white border border-stone-200 text-stone-700 hover:border-stone-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

function refreshPageGrids() {
  renderBestSellers();
}

document.addEventListener("DOMContentLoaded", async () => {
  const bsGrid = document.getElementById("bestsellers-grid");
  if (bsGrid) bsGrid.innerHTML = skeletonGrid(8);

  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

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
        b.classList.toggle("bg-stone-900",     active);
        b.classList.toggle("border-stone-900", active);
        b.classList.toggle("text-white",       active);
        b.classList.toggle("bg-white",         !active);
        b.classList.toggle("border-stone-200", !active);
        b.classList.toggle("text-stone-700",   !active);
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
