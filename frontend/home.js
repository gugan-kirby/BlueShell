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
  slides.forEach((s, idx) => s.classList.toggle("opacity-100", idx === bannerIndex));
  slides.forEach((s, idx) => s.classList.toggle("opacity-0", idx !== bannerIndex));
  dots.forEach((d, idx) => {
    d.classList.toggle("bg-white", idx === bannerIndex);
    d.classList.toggle("w-6",     idx === bannerIndex);
    d.classList.toggle("bg-white/40", idx !== bannerIndex);
    d.classList.toggle("w-2.5",   idx !== bannerIndex);
  });
}

function startBannerRotation() {
  clearInterval(bannerTimer);
  bannerTimer = setInterval(() => showBanner(bannerIndex + 1), 5000);
}

async function renderBannerSlider() {
  const section = document.getElementById("banner-slider-section");
  const wrap    = document.getElementById("banner-slides");
  const dotsBox = document.getElementById("banner-dots");
  if (!section || !wrap) return;

  const banners = await apiGetBanners();
  if (!banners || !banners.length) { section.remove(); return; }

  section.classList.remove("hidden");
  wrap.innerHTML = banners.map((b, i) => `
    <a href="${safeUrl(b.buttonUrl || "shop.html", "shop.html")}" class="banner-slide absolute inset-0 block transition-opacity duration-700 ${i === 0 ? "opacity-100" : "opacity-0"}">
      <img src="${safeUrl(b.image)}" alt="${esc(b.title)}" class="absolute inset-0 w-full h-full object-cover"/>
      <div class="absolute inset-0 bg-gradient-to-r from-slate-900/85 via-slate-900/50 to-transparent"></div>
      <div class="relative z-10 h-full flex flex-col justify-center px-8 sm:px-14 max-w-2xl">
        ${b.subtitle ? `<p class="text-xs font-bold text-brand-300 uppercase tracking-widest mb-2">${esc(b.subtitle)}</p>` : ""}
        <h3 class="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight mb-3">${esc(b.title)}</h3>
        ${b.description ? `<p class="text-sm sm:text-base text-slate-200 leading-relaxed mb-5 line-clamp-2">${esc(b.description)}</p>` : ""}
        ${b.buttonText ? `<span class="inline-block w-fit text-sm font-bold text-white bg-brand-600 hover:bg-brand-700 px-5 py-2.5 rounded-xl transition">${esc(b.buttonText)} →</span>` : ""}
      </div>
    </a>`).join("");

  dotsBox.innerHTML = banners.map((_, i) => `
    <button data-banner-dot="${i}" aria-label="Go to banner ${i + 1}" class="h-2.5 rounded-full transition-all duration-300 ${i === 0 ? "w-6 bg-white" : "w-2.5 bg-white/40"}"></button>`).join("");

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
   RENDER: CATEGORIES GRID
--------------------------------------------------------- */
function renderCategories() {
  const wrap = document.getElementById("category-grid");
  if (!wrap) return;
  wrap.innerHTML = categoryMeta.map((c) => {
    const count = products.filter((p) => p.category === c.name).length;
    return `
    <a href="categories.html?cat=${encodeURIComponent(c.name)}" class="group relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-xl transition duration-300 text-left">
      <div class="aspect-[4/3] overflow-hidden">
        <img src="${safeUrl(productImage(c.name))}" class="w-full h-full object-cover transition duration-300 group-hover:scale-105 group-hover:-translate-y-1" alt="${esc(c.name)}"/>
      </div>
      <div class="p-3 flex items-center justify-between">
        <div>
          <p class="font-semibold text-sm text-slate-900">${esc(c.name)}</p>
          <p class="text-xs text-slate-500">${count} products</p>
        </div>
        <span class="text-blue-600 group-hover:translate-x-1 transition">→</span>
      </div>
    </a>`;
  }).join("");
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
   RENDER: NEW ARRIVALS PREVIEW (latest 4)
--------------------------------------------------------- */
function renderNewArrivalsPreview() {
  const wrap = document.getElementById("newarrivals-preview-grid");
  if (!wrap) return;
  wrap.innerHTML = products.slice().reverse().slice(0, 4).map(productCardHTML).join("");
}

/* ---------------------------------------------------------
   RENDER: BEST SELLERS PREVIEW
--------------------------------------------------------- */
function renderBestSellersPreview() {
  const wrap = document.getElementById("bestsellers-preview-grid");
  if (!wrap) return;
  const list = products.slice().sort((a, b) => (b.rating * b.reviews) - (a.rating * a.reviews)).slice(0, 4);
  wrap.innerHTML = list.map(productCardHTML).join("");
}

/* ---------------------------------------------------------
   RENDER: FLASH SALE PRODUCTS
--------------------------------------------------------- */
function renderFlashProducts() {
  const wrap = document.getElementById("flash-grid");
  if (!wrap) return;
  wrap.innerHTML = products.filter((p) => p.discount >= 22).slice(0, 4).map(productCardHTML).join("");
}

/* ---------------------------------------------------------
   FLASH SALE COUNTDOWN
--------------------------------------------------------- */
function initFlashSale() {
  let remaining = 2 * 86400 + 15 * 3600 + 42 * 60 + 18;
  const el = document.getElementById("flash-countdown");
  if (!el) return;
  function tick() {
    if (remaining <= 0) {
      el.innerHTML = `<span class="text-lg font-bold text-white">Sale Ended</span>`;
      clearInterval(timer);
      return;
    }
    remaining--;
    const d = Math.floor(remaining / 86400);
    const h = Math.floor((remaining % 86400) / 3600);
    const m = Math.floor((remaining % 3600) / 60);
    const s = remaining % 60;
    const seg = (val, label) => `
      <div class="bg-white/10 rounded-xl px-4 py-3 text-center min-w-[70px]">
        <p class="text-xl font-bold text-white tabular-nums">${String(val).padStart(2, "0")}</p>
        <p class="text-[10px] uppercase tracking-wide text-blue-100">${label}</p>
      </div>`;
    el.innerHTML = seg(d, "Days") + seg(h, "Hours") + seg(m, "Minutes") + seg(s, "Seconds");
  }
  tick();
  const timer = setInterval(tick, 1000);
}

/* ---------------------------------------------------------
   RENDER: TESTIMONIALS
--------------------------------------------------------- */
function renderTestimonials() {
  const wrap = document.getElementById("testimonials-grid");
  if (!wrap) return;
  wrap.innerHTML = testimonials.map((t) => `
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col gap-3">
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-full bg-blue-100 text-blue-700 font-semibold flex items-center justify-center">${t.name.split(" ").map(n => n[0]).join("")}</div>
        <div>
          <p class="font-semibold text-sm text-slate-900">${t.name}</p>
          ${t.verified ? `<p class="text-[11px] text-emerald-600 font-medium">✓ Verified Purchase</p>` : ""}
        </div>
      </div>
      <div class="text-amber-500 text-sm">${starString(t.rating)}</div>
      <p class="text-sm text-slate-600 leading-relaxed">${t.text}</p>
    </div>`).join("");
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
  renderNewArrivalsPreview();
  renderBestSellersPreview();
  renderFlashProducts();
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  // Load products from API first
  await loadProductsFromAPI();
  await syncCartFromAPI();
  await syncWishlistFromAPI();

  // Dynamic homepage banners from the backend
  renderBannerSlider();

  // Hero & banner images
  const heroImg = document.querySelector("[data-hero-img]");
  if (heroImg) heroImg.src = HERO_IMAGE;
  const bannerImg = document.querySelector("[data-banner-img]");
  if (bannerImg) bannerImg.src = BANNER_IMAGE;


  renderCategories();
  renderFeatured();
  renderNewArrivalsPreview();
  renderBestSellersPreview();
  renderFlashProducts();
  renderTestimonials();
  initFlashSale();

  initSharedEvents();

  // Newsletter form
  document.body.addEventListener("submit", (e) => {
    if (e.target.id === "newsletter-form") {
      e.preventDefault();
      handleNewsletterSubmit(document.getElementById("newsletter-email").value);
    }
  });
});
