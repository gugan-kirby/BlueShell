/* =============================================================
   categories.js — Categories page logic
============================================================= */

let activeCat = null; // null = overview grid; string = filtered product view

/* ---------------------------------------------------------
   READ URL PARAM
--------------------------------------------------------- */
function readURLParams() {
  const params = new URLSearchParams(window.location.search);
  const cat = params.get("cat");
  if (cat) activeCat = cat;
}

/* ---------------------------------------------------------
   RENDER: ALL CATEGORIES OVERVIEW
--------------------------------------------------------- */
function renderCategoryOverview() {
  const wrap = document.getElementById("categories-overview");
  if (!wrap) return;
  wrap.innerHTML = categoryMeta
    .map((c) => {
      const count = products.filter((p) => p.category === c.name).length;
      return `
      <a href="categories.html?cat=${encodeURIComponent(c.name)}"
         class="group relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-xl transition duration-300">
        <div class="aspect-[4/3] overflow-hidden">
          <img src="${safeUrl(productImage(c.name))}" class="w-full h-full object-cover transition duration-300 group-hover:scale-105 group-hover:-translate-y-1" alt="${esc(c.name)}"/>
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <p class="font-semibold text-base text-slate-900">${esc(c.name)}</p>
            <p class="text-xs text-slate-500 mt-0.5">${count} products</p>
          </div>
          <span class="text-blue-600 group-hover:translate-x-1 transition text-lg">→</span>
        </div>
      </a>`;
    })
    .join("");
}

/* ---------------------------------------------------------
   RENDER: PRODUCTS FOR A SPECIFIC CATEGORY
--------------------------------------------------------- */
let catPage = 1;
const CAT_PER_PAGE = 8;

function renderCategoryProducts() {
  const section = document.getElementById("cat-products-section");
  const overview = document.getElementById("cat-overview-section");
  if (!section || !overview) return;

  if (!activeCat) {
    section.classList.add("hidden");
    overview.classList.remove("hidden");
    return;
  }

  overview.classList.add("hidden");
  section.classList.remove("hidden");

  // Heading
  const heading = document.getElementById("cat-products-heading");
  if (heading) heading.textContent = activeCat;

  // Breadcrumb
  const bc = document.getElementById("cat-breadcrumb-name");
  if (bc) bc.textContent = activeCat;

  // Banner image
  const banner = document.getElementById("cat-banner-img");
  if (banner) {
    banner.src = productImage(activeCat);
    banner.alt = activeCat;
  }

  const list = products.filter((p) => p.category === activeCat);
  const totalPages = Math.max(1, Math.ceil(list.length / CAT_PER_PAGE));
  if (catPage > totalPages) catPage = totalPages;

  const start   = (catPage - 1) * CAT_PER_PAGE;
  const items   = list.slice(start, start + CAT_PER_PAGE);
  const countEl = document.getElementById("cat-product-count");
  if (countEl) countEl.textContent = `${list.length} products`;

  const grid = document.getElementById("cat-product-grid");
  if (!grid) return;
  grid.innerHTML = items.length
    ? items.map(productCardHTML).join("")
    : emptyStateHTML("No products in this category.", "", null);

  // Pagination
  const pag = document.getElementById("cat-pagination");
  if (!pag) return;
  if (totalPages <= 1) { pag.innerHTML = ""; return; }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button data-cat-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      catPage === i ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-blue-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

/* ---------------------------------------------------------
   REFRESH (wishlist toggle)
--------------------------------------------------------- */
function refreshPageGrids() {
  renderCategoryProducts();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  readURLParams();
  renderCategoryOverview();
  renderCategoryProducts();
  initSharedEvents();

  document.body.addEventListener("click", (e) => {
    // category pagination
    const pageBtn = e.target.closest("[data-cat-page]");
    if (pageBtn) {
      catPage = Number(pageBtn.dataset.catPage);
      renderCategoryProducts();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});
