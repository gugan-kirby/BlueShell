/* =============================================================
   home.js — Home page specific logic
============================================================= */

/* ---------------------------------------------------------
   RENDER: DYNAMIC BANNER SLIDER (GET /api/banners)
   Banners are managed in the admin dashboard; the homepage
   loads them dynamically via DOM manipulation.
--------------------------------------------------------- */
let bannerTimer = null;
let bannerIndex = 0;

function showBanner(i) {
  const slides = document.querySelectorAll("#banner-slides .banner-slide");
  const dots   = document.querySelectorAll("#banner-dots button");
  if (!slides.length) return;
  bannerIndex = (i + slides.length) % slides.length;
  slides.forEach((s, idx) => {
    s.classList.toggle("opacity-100", idx === bannerIndex);
    s.classList.toggle("opacity-0", idx !== bannerIndex);
    s.classList.toggle("pointer-events-none", idx !== bannerIndex);
    s.tabIndex = idx === bannerIndex ? 0 : -1;
  });
  dots.forEach((d, idx) => {
    d.classList.toggle("bg-white", idx === bannerIndex);
    d.classList.toggle("w-6",     idx === bannerIndex);
    d.classList.toggle("bg-white/50", idx !== bannerIndex);
    d.classList.toggle("w-2",     idx !== bannerIndex);
  });
}

function startBannerRotation() {
  clearInterval(bannerTimer);
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  bannerTimer = setInterval(() => showBanner(bannerIndex + 1), 6000);
}

async function renderBannerSlider() {
  const section  = document.getElementById("banner-slider-section");
  const fallback = document.getElementById("hero-fallback");
  const wrap     = document.getElementById("banner-slides");
  const dotsBox  = document.getElementById("banner-dots");
  if (!section || !wrap) return;

  const banners = await apiGetBanners();
  if (!banners || !banners.length) {
    section.remove();
    if (fallback) fallback.classList.remove("hidden");
    return;
  }
  if (fallback) fallback.remove();

  section.classList.remove("hidden");
  wrap.innerHTML = banners.map((b, i) => `
    <a href="${safeUrl(b.buttonUrl || "shop.html", "shop.html")}" class="banner-slide absolute inset-0 block transition-opacity duration-700 ${i === 0 ? "opacity-100" : "opacity-0 pointer-events-none"}">
      <img src="${safeUrl(b.image)}" alt="" class="absolute inset-0 h-full w-full object-cover"/>
      <div class="absolute inset-0 bg-gradient-to-t from-stone-900/80 via-stone-900/35 to-stone-900/5"></div>
      <div class="absolute inset-x-0 bottom-0 z-10 flex flex-col items-start px-6 pb-20 sm:px-12 sm:pb-24">
        ${b.subtitle ? `<p class="eyebrow mb-2 text-white/80">${esc(b.subtitle)}</p>` : ""}
        <h2 class="max-w-md text-3xl font-semibold tracking-tight text-white sm:text-4xl">${esc(b.title)}</h2>
        ${b.description ? `<p class="mt-3 line-clamp-2 max-w-md text-sm text-white/85 sm:text-base">${esc(b.description)}</p>` : ""}
        ${b.buttonText ? `<span class="btn btn-lg mt-6 bg-white text-stone-900 hover:bg-stone-100">${esc(b.buttonText)}</span>` : ""}
      </div>
    </a>`).join("");

  if (banners.length < 2) {
    document.getElementById("banner-prev")?.remove();
    document.getElementById("banner-next")?.remove();
    dotsBox.remove();
    showBanner(0);
    return;
  }

  dotsBox.innerHTML = banners.map((_, i) => `
    <button type="button" data-banner-dot="${i}" aria-label="Go to banner ${i + 1}" class="h-2 rounded-full transition-all duration-300 ${i === 0 ? "w-6 bg-white" : "w-2 bg-white/50"}"></button>`).join("");

  showBanner(0);
  startBannerRotation();

  document.getElementById("banner-next")?.addEventListener("click", () => { showBanner(bannerIndex + 1); startBannerRotation(); });
  document.getElementById("banner-prev")?.addEventListener("click", () => { showBanner(bannerIndex - 1); startBannerRotation(); });
  dotsBox.addEventListener("click", (e) => {
    const dot = e.target.closest("[data-banner-dot]");
    if (dot) { showBanner(Number(dot.dataset.bannerDot)); startBannerRotation(); }
  });
}

/* ---------------------------------------------------------
   RENDER: CATEGORIES GRID (categories without products are hidden)
--------------------------------------------------------- */
function renderCategories() {
  const wrap = document.getElementById("category-grid");
  if (!wrap) return;
  const list = categoryMeta.filter((c) => products.some((p) => p.category === c.name));
  if (!list.length) { document.getElementById("category-section")?.classList.add("hidden"); return; }
  wrap.innerHTML = list.map((c) => `
    <a href="categories.html?cat=${encodeURIComponent(c.name)}" class="group block">
      <div class="aspect-square overflow-hidden rounded-xl bg-stone-100">
        <img src="${safeUrl(productImage(c.name))}" loading="lazy" class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" alt=""/>
      </div>
      <p class="mt-3 text-sm font-medium text-stone-900">${esc(c.name)}</p>
    </a>`).join("");
}

/* ---------------------------------------------------------
   RENDER: FEATURED PRODUCTS
--------------------------------------------------------- */
function renderFeatured() {
  const wrap = document.getElementById("featured-grid");
  if (!wrap) return;
  wrap.innerHTML = products.slice(0, 8).map(productCardHTML).join("");
}

/* ---------------------------------------------------------
   STATIC ICONS (data-icon hooks in index.html)
--------------------------------------------------------- */
function renderStaticIcons() {
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, "w-5 h-5");
  });
}

/* ---------------------------------------------------------
   NEWSLETTER
--------------------------------------------------------- */
function handleNewsletterSubmit(email) {
  const msgEl = document.getElementById("newsletter-message");
  if (!msgEl) return;
  if (!email.trim()) { msgEl.innerHTML = alertHTML("Please enter your email address.", "error"); return; }
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email)) { msgEl.innerHTML = alertHTML("Please enter a valid email address.", "error"); return; }
  msgEl.innerHTML = alertHTML("You're subscribed! Watch your inbox for BlueShell drops.", "success");
  const inp = document.getElementById("newsletter-email");
  if (inp) inp.value = "";
}

/* ---------------------------------------------------------
   REFRESH grids after wishlist toggle
--------------------------------------------------------- */
function refreshPageGrids() {
  renderFeatured();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  renderStaticIcons();
  const featuredGrid = document.getElementById("featured-grid");
  if (featuredGrid) featuredGrid.innerHTML = skeletonGrid(8);

  // Load products from API first
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  // Dynamic homepage banners from the backend
  renderBannerSlider();

  renderCategories();
  renderFeatured();

  initSharedEvents();

  // Newsletter form
  document.body.addEventListener("submit", (e) => {
    if (e.target.id === "newsletter-form") {
      e.preventDefault();
      handleNewsletterSubmit(document.getElementById("newsletter-email").value);
    }
  });
});
