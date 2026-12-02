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
  const all = ["All", ...categoryMeta.map((c) => c.name)];
  wrap.innerHTML = all
    .map(
      (c) => `
    <label class="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
      <input type="radio" name="shop-cat" value="${c}" ${shopState.category === c ? "checked" : ""} class="accent-blue-600" data-shop-category />
      ${c}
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
    grid.className = "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5";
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
    html += `<button data-shop-page="${i}" class="w-9 h-9 rounded-lg text-sm font-semibold ${
      shopState.page === i
        ? "bg-blue-600 text-white"
        : "bg-white border border-slate-200 text-slate-600 hover:border-blue-400"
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
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  readURLParams();
  renderShop();
  initSharedEvents();

  // Update active category label if set from URL
  if (shopState.category !== "All") {
    const heading = document.getElementById("shop-heading");
    if (heading) heading.textContent = shopState.category;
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
        b.classList.toggle("bg-blue-600", b === viewBtn);
        b.classList.toggle("text-white", b === viewBtn);
        b.classList.toggle("text-slate-600", b !== viewBtn);
      });
      renderShop();
      return;
    }

    // clear filters
    const clearBtn = e.target.closest('[data-action="clear-filters"]');
    if (clearBtn) {
      shopState = { category: "All", sort: "featured", search: "", view: shopState.view, page: 1, perPage: 8, price: 200000, rating: 0 };
      const sortEl = document.getElementById("shop-sort");
      if (sortEl) sortEl.value = "featured";
      const priceEl = document.getElementById("shop-price-range");
      if (priceEl) priceEl.value = 200000;
      const priceLabel = document.getElementById("shop-price-label");
      if (priceLabel) priceLabel.textContent = formatINR(200000);
      renderShop();
      return;
    }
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
