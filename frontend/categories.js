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
   HELPERS
--------------------------------------------------------- */
function categoriesWithProducts() {
  return categoryMeta.filter((c) => products.some((p) => p.category === c.name));
}

/* ---------------------------------------------------------
   RENDER: CATEGORY PILLS
--------------------------------------------------------- */
function renderCategoryPills() {
  const wrap = document.getElementById("cat-pills");
  if (!wrap) return;
  const pill = (label, value) => {
    const active = (value || null) === activeCat;
    return `<button type="button" data-cat-pill="${esc(value)}" aria-pressed="${active}" class="shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
      active ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"
    }">${esc(label)}</button>`;
  };
  wrap.innerHTML = pill("All", "") + categoriesWithProducts().map((c) => pill(c.name, c.name)).join("");
}

/* ---------------------------------------------------------
   RENDER: ALL CATEGORIES OVERVIEW
--------------------------------------------------------- */
function renderCategoryOverview() {
  const wrap = document.getElementById("categories-overview");
  if (!wrap) return;
  wrap.innerHTML = categoriesWithProducts()
    .map((c) => {
      const count = products.filter((p) => p.category === c.name).length;
      return `
      <a href="categories.html?cat=${encodeURIComponent(c.name)}" data-cat-link="${esc(c.name)}" class="group block">
        <div class="aspect-square overflow-hidden rounded-xl bg-stone-100">
          <img src="${safeUrl(productImage(c.name))}" loading="lazy" class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" alt=""/>
        </div>
        <p class="mt-3 text-sm font-medium text-stone-900">${esc(c.name)}</p>
        <p class="text-sm text-stone-500">${count} ${count === 1 ? "product" : "products"}</p>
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

  const heading = document.getElementById("cat-heading");
  const desc    = document.getElementById("cat-description");
  const bcName  = document.getElementById("cat-breadcrumb-name");
  const bcSep   = document.getElementById("cat-breadcrumb-sep");

  renderCategoryPills();

  if (!activeCat) {
    section.classList.add("hidden");
    overview.classList.remove("hidden");
    if (heading) heading.textContent = "All categories";
    if (desc) desc.textContent = "Browse our full range of collections.";
    if (bcName) bcName.textContent = "";
    if (bcSep) bcSep.classList.add("hidden");
    document.title = "Categories \u2014 BlueShell";
    return;
  }

  overview.classList.add("hidden");
  section.classList.remove("hidden");

  if (heading) heading.textContent = activeCat;
  if (desc) desc.textContent = `Everything in ${activeCat}.`;
  if (bcName) bcName.textContent = activeCat;
  if (bcSep) bcSep.classList.remove("hidden");
  document.title = `${activeCat} \u2014 BlueShell`;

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
    html += `<button type="button" data-cat-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      catPage === i ? "bg-stone-900 text-white" : "bg-white border border-stone-200 text-stone-700 hover:border-stone-400"
    }">${i}</button>`;
  }
  pag.innerHTML = html;
}

function selectCategory(name) {
  activeCat = name || null;
  catPage = 1;
  const url = activeCat ? `categories.html?cat=${encodeURIComponent(activeCat)}` : "categories.html";
  try { history.replaceState(null, "", url); } catch (_) { /* file:// or sandboxed */ }
  renderCategoryProducts();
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
  const overviewEl = document.getElementById("categories-overview");
  if (overviewEl) overviewEl.innerHTML = skeletonGrid(8);

  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  readURLParams();
  renderCategoryOverview();
  renderCategoryProducts();
  initSharedEvents();

  document.body.addEventListener("click", (e) => {
    // category pills and overview tiles
    const pill = e.target.closest("[data-cat-pill]");
    if (pill) { selectCategory(pill.dataset.catPill); return; }
    const link = e.target.closest("[data-cat-link]");
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      selectCategory(link.dataset.catLink);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // category pagination
    const pageBtn = e.target.closest("[data-cat-page]");
    if (pageBtn) {
      catPage = Number(pageBtn.dataset.catPage);
      renderCategoryProducts();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});
