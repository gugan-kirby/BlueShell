/* layout.js: shared storefront chrome (header, mobile menu, toasts, quick-view shell, footer).
   Runs synchronously at the end of <body>, before shared.js, so every element exists before
   shared.js wires events on DOMContentLoaded. All markup is constant: no user data here. */
(function () {
  const NAV = [
    { page: "shop",         href: "shop.html",         label: "Shop" },
    { page: "categories",   href: "categories.html",   label: "Categories" },
    { page: "new-arrivals", href: "new-arrivals.html", label: "New Arrivals" },
    { page: "best-sellers", href: "best-sellers.html", label: "Best Sellers" },
    { page: "deals",        href: "deals.html",        label: "Deals" },
  ];
  const headerSlot = document.getElementById("site-header");
  const footerSlot = document.getElementById("site-footer");
  const active = headerSlot ? headerSlot.dataset.page : "";

  const desktopLink = (n) => n.page === active
    ? `<a href="${n.href}" aria-current="page" class="text-sm font-medium text-stone-900">${n.label}</a>`
    : `<a href="${n.href}" class="text-sm font-medium text-stone-500 transition-colors hover:text-stone-900">${n.label}</a>`;
  const mobileLink = (n) => n.page === active
    ? `<a href="${n.href}" aria-current="page" class="block rounded-lg bg-stone-100 px-3 py-2.5 text-base font-medium text-stone-900">${n.label}</a>`
    : `<a href="${n.href}" class="block rounded-lg px-3 py-2.5 text-base font-medium text-stone-600 hover:bg-stone-50">${n.label}</a>`;
  const countBadge = (cls) =>
    `<span class="${cls} hidden absolute -right-0.5 -top-0.5 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-stone-900 px-1 text-[10px] font-semibold text-white flex"></span>`;

  if (headerSlot) {
    headerSlot.outerHTML = `
<a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow">Skip to content</a>
<header class="sticky top-0 z-50 border-b border-stone-200 bg-white/95 backdrop-blur">
  <div class="container-page flex flex-wrap items-center gap-x-6 gap-y-3 py-3 lg:h-16 lg:flex-nowrap lg:py-0">
    <button id="mobile-menu-toggle" type="button" class="btn-icon -ml-2 lg:hidden" aria-label="Open menu" aria-controls="mobile-menu">${icon("menu")}</button>
    <a href="index.html" class="text-lg font-semibold tracking-tight text-stone-900">BlueShell</a>
    <nav class="hidden items-center gap-7 lg:flex" aria-label="Primary">${NAV.map(desktopLink).join("")}</nav>
    <div id="search-wrap" class="relative order-last w-full md:order-none md:ml-auto md:w-auto md:flex-1 md:max-w-sm">
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400">${icon("search", "w-4 h-4")}</span>
      <input id="global-search" type="search" placeholder="Search products" autocomplete="off" aria-label="Search products" class="input pl-9" />
      <div id="search-suggestions" class="absolute z-50 mt-2 hidden w-full overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg"></div>
    </div>
    <div class="ml-auto flex items-center gap-1 md:ml-0">
      <a href="account.html" class="btn btn-ghost btn-sm">${icon("user")}<span class="hidden sm:inline">Sign in</span></a>
      <a href="account.html#wishlist" class="btn-icon relative" aria-label="Wishlist">${icon("heart")}${countBadge("wishlist-count")}</a>
      <a href="account.html#cart" class="btn-icon relative" aria-label="Cart">${icon("bag")}${countBadge("cart-count")}</a>
    </div>
  </div>
</header>
<div id="mobile-menu" class="fixed inset-0 z-[60] hidden lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
  <div id="mobile-menu-overlay" class="absolute inset-0 bg-stone-900/40"></div>
  <div class="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col gap-6 bg-white p-5 shadow-xl">
    <div class="flex items-center justify-between">
      <a href="index.html" class="text-lg font-semibold tracking-tight">BlueShell</a>
      <button id="mobile-menu-close" type="button" class="btn-icon" aria-label="Close menu">${icon("x")}</button>
    </div>
    <nav class="flex flex-col gap-1" aria-label="Mobile">${NAV.map(mobileLink).join("")}</nav>
    <div class="mt-auto flex flex-col gap-1 border-t border-stone-200 pt-4 text-sm">
      <a href="about.html" class="rounded-lg px-3 py-2 text-stone-600 hover:bg-stone-50">About</a>
      <a href="contact.html" class="rounded-lg px-3 py-2 text-stone-600 hover:bg-stone-50">Contact</a>
    </div>
  </div>
</div>
<div id="toast-container" class="fixed bottom-4 right-4 z-[100] flex flex-col items-end gap-2" aria-live="polite"></div>
<div id="quickview-modal" class="fixed inset-0 z-[70] hidden items-center justify-center p-4 flex" role="dialog" aria-modal="true" aria-label="Product quick view">
  <div id="quickview-overlay" class="absolute inset-0 bg-stone-900/40"></div>
  <div class="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl sm:p-8">
    <button id="quickview-close" type="button" class="btn-icon absolute right-3 top-3" aria-label="Close">${icon("x")}</button>
    <div id="quickview-body"></div>
  </div>
</div>`;
  }

  if (footerSlot) {
    const col = (title, links) => `
      <div>
        <h3 class="text-sm font-semibold text-stone-900">${title}</h3>
        <ul class="mt-4 space-y-3 text-sm">${links.map(([href, label]) => `<li><a href="${href}" class="text-stone-500 hover:text-stone-900">${label}</a></li>`).join("")}</ul>
      </div>`;
    footerSlot.outerHTML = `
<footer class="mt-16 border-t border-stone-200 bg-stone-100">
  <div class="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
    <div>
      <a href="index.html" class="text-lg font-semibold tracking-tight text-stone-900">BlueShell</a>
      <p class="mt-3 max-w-xs text-sm text-stone-500">Everyday essentials, chosen with care.</p>
    </div>
    ${col("Shop", [["shop.html", "All products"], ["new-arrivals.html", "New arrivals"], ["best-sellers.html", "Best sellers"], ["deals.html", "Deals"]])}
    ${col("Help", [["account.html#orders", "Track an order"], ["contact.html", "Contact us"]])}
    ${col("Company", [["about.html", "About"], ["contact.html", "Contact"]])}
  </div>
  <div class="border-t border-stone-200">
    <p class="container-page py-6 text-xs text-stone-500">&copy; ${new Date().getFullYear()} BlueShell. All rights reserved.</p>
  </div>
</footer>`;
  }
})();
