/* =============================================================
   shop.js — Shop page logic
============================================================= */

let shopState = {
  category: "All",
  sort: "featured",
  search: "",
  view: "grid",
  page: 1,
  perPage: 8,
  price: 200000,
  rating: 0,
};
let shopPriceMax = 200000;

/* Price slider maximum = largest product price, rounded up to the next 1,000 */
function initPriceRange() {
  const max = products.reduce((m, p) => Math.max(m, Number(p.price) || 0), 0);
  shopPriceMax = max > 0 ? (Math.floor(max / 1000) + 1) * 1000 : 200000;
  shopState.price = shopPriceMax;
  const el = document.getElementById("shop-price-range");
  if (el) { el.max = shopPriceMax; el.value = shopPriceMax; }
  const lbl = document.getElementById("shop-price-label");
  if (lbl) lbl.textContent = formatINR(shopPriceMax);
}

/* ---------------------------------------------------------
   MOBILE FILTER PANEL (same DOM, toggled classes)
--------------------------------------------------------- */
function setFiltersOpen(open) {
  const panel = document.getElementById("shop-filters");
  const overlay = document.getElementById("shop-filter-overlay");
  const btn = document.getElementById("shop-filter-open");
  if (!panel) return;
  panel.classList.toggle("-translate-x-full", !open);
  panel.classList.toggle("invisible", !open);
  if (overlay) overlay.classList.toggle("hidden", !open);
  if (btn) btn.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("overflow-hidden", open);
  if (open) document.getElementById("shop-filter-close")?.focus();
  else btn?.focus();
}

function renderStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, "w-5 h-5");
  });
}

/* ---------------------------------------------------------
   READ URL PARAM — allow linking from categories page
--------------------------------------------------------- */
function readURLParams() {
  const params = new URLSearchParams(window.location.search);
  const cat = params.get("cat");
  if (cat) shopState.category = cat;
}

/* ---------------------------------------------------------
   FILTERS SIDEBAR
--------------------------------------------------------- */
function renderShopFilters() {
  const wrap = document.getElementById("shop-category-filters");
  if (!wrap) return;
  const all = ["All", ...categoryMeta.filter((c) => products.some((p) => p.category === c.name)).map((c) => c.name)];
  wrap.innerHTML = all
    .map(
      (c) => `
    <label class="flex cursor-pointer items-center gap-2 text-sm text-stone-600">
      <input type="radio" name="shop-cat" value="${esc(c)}" ${shopState.category === c ? "checked" : ""} class="accent-stone-900" data-shop-category />
      ${esc(c)}
    </label>`
    )
    .join("");
}

/* ---------------------------------------------------------
   FILTER / SORT LOGIC
--------------------------------------------------------- */
function getFilteredProducts() {
  let list = products.slice();
  if (shopState.category !== "All") list = list.filter((p) => p.category === shopState.category);
  if (shopState.rating > 0) list = list.filter((p) => p.rating >= shopState.rating);
  list = list.filter((p) => p.price <= shopState.price);
  if (shopState.search.trim()) {
    const q = shopState.search.trim().toLowerCase();
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }
  switch (shopState.sort) {
    case "price-low":  list.sort((a, b) => a.price - b.price);           break;
    case "price-high": list.sort((a, b) => b.price - a.price);           break;
    case "newest":     list.sort((a, b) => String(b.id).localeCompare(String(a.id)));                 break;
    case "rating":     list.sort((a, b) => b.rating - a.rating);         break;
    default: break;
  }
  return list;
}

/* ---------------------------------------------------------
   RENDER SHOP GRID
--------------------------------------------------------- */
function renderShop() {
  renderShopFilters();

  const list = getFilteredProducts();
  const countEl = document.getElementById("shop-product-count");
  if (countEl) countEl.textContent = `${list.length} products`;

  const totalPages = Math.max(1, Math.ceil(list.length / shopState.perPage));
  if (shopState.page > totalPages) shopState.page = totalPages;
  const start = (shopState.page - 1) * shopState.perPage;
  const pageItems = list.slice(start, start + shopState.perPage);

  const grid = document.getElementById("shop-product-grid");
  if (!grid) return;

  if (pageItems.length === 0) {
    grid.className = "";
    grid.innerHTML = emptyStateHTML("No products found.", "Try another search or clear your filters.", "clear-filters");
  } else if (shopState.view === "grid") {
    grid.className = "grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3";
    grid.innerHTML = pageItems.map(productCardHTML).join("");
  } else {
    grid.className = "flex flex-col gap-4";
    grid.innerHTML = pageItems.map(productListRowHTML).join("");
  }

  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const wrap = document.getElementById("shop-pagination");
  if (!wrap) return;
  if (totalPages <= 1) { wrap.innerHTML = ""; return; }
  let html = "";
  for (let i = 1; i <= totalPages; i++) {
    html += `<button type="button" data-shop-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      shopState.page === i
        ? "bg-stone-900 text-white"
        : "bg-white border border-stone-200 text-stone-700 hover:border-stone-400"
    }">${i}</button>`;
  }
  wrap.innerHTML = html;
}

/* ---------------------------------------------------------
   REFRESH (called after wishlist toggle)
--------------------------------------------------------- */
function refreshPageGrids() {
  renderShop();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  renderStaticIcons();
  const skelGrid = document.getElementById("shop-product-grid");
  if (skelGrid) skelGrid.innerHTML = skeletonGrid(8);

  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  initPriceRange();
  readURLParams();
  renderShop();
  initSharedEvents();

  // Update active category label if set from URL
  if (shopState.category !== "All") {
    const heading = document.getElementById("shop-heading");
    if (heading) heading.textContent = shopState.category;
    document.title = `${shopState.category} \u2014 BlueShell`;
  }

  /* ---- Shop-specific events ---- */
  document.body.addEventListener("click", (e) => {
    // pagination
    const pageBtn = e.target.closest("[data-shop-page]");
    if (pageBtn) {
      shopState.page = Number(pageBtn.dataset.shopPage);
      renderShop();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // view toggle
    const viewBtn = e.target.closest("[data-shop-view]");
    if (viewBtn) {
      shopState.view = viewBtn.dataset.shopView;
      document.querySelectorAll("[data-shop-view]").forEach((b) => {
        b.classList.toggle("bg-stone-100", b === viewBtn);
        b.setAttribute("aria-pressed", String(b === viewBtn));
      });
      renderShop();
      return;
    }

    // mobile filter panel
    if (e.target.closest("#shop-filter-open")) { setFiltersOpen(true); return; }
    if (e.target.closest("#shop-filter-close") || e.target.id === "shop-filter-overlay") { setFiltersOpen(false); return; }

    // clear filters
    const clearBtn = e.target.closest('[data-action="clear-filters"]');
    if (clearBtn) {
      shopState = { category: "All", sort: "featured", search: "", view: shopState.view, page: 1, perPage: 8, price: shopPriceMax, rating: 0 };
      const sortEl = document.getElementById("shop-sort");
      if (sortEl) sortEl.value = "featured";
      const priceEl = document.getElementById("shop-price-range");
      if (priceEl) priceEl.value = shopPriceMax;
      const priceLabel = document.getElementById("shop-price-label");
      if (priceLabel) priceLabel.textContent = formatINR(shopPriceMax);
      const searchEl = document.getElementById("shop-search");
      if (searchEl) searchEl.value = "";
      const allRating = document.querySelector('input[name="shop-rating"][value="0"]');
      if (allRating) allRating.checked = true;
      renderShop();
      return;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.getElementById("shop-filter-open")?.getAttribute("aria-expanded") === "true") setFiltersOpen(false);
  });

  document.body.addEventListener("input", (e) => {
    if (e.target.id === "shop-search") {
      shopState.search = e.target.value;
      shopState.page = 1;
      renderShop();
    }
    if (e.target.id === "shop-price-range") {
      shopState.price = Number(e.target.value);
      const lbl = document.getElementById("shop-price-label");
      if (lbl) lbl.textContent = formatINR(shopState.price);
      shopState.page = 1;
      renderShop();
    }
  });

  document.body.addEventListener("change", (e) => {
    if (e.target.name === "shop-cat") {
      shopState.category = e.target.value;
      shopState.page = 1;
      renderShop();
    }
    if (e.target.id === "shop-sort") {
      shopState.sort = e.target.value;
      renderShop();
    }
    if (e.target.name === "shop-rating") {
      shopState.rating = Number(e.target.value);
      shopState.page = 1;
      renderShop();
    }
  });
});
