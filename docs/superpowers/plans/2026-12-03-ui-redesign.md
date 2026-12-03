# UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle all 10 BlueShell frontend pages into a clean, minimal, production-grade retail UI with no emojis, built on one shared design layer.

**Architecture:**
- Tailwind is compiled with the CLI from repo-root tooling into the committed file `frontend/assets/app.css`, replacing the CDN runtime.
- `frontend/assets/icons.js` provides SVG icons.
- `frontend/assets/layout.js` renders the shared storefront header and footer.
- `shared.js` keeps all its logic; only its HTML renderers change.
- Page markup is restyled with the shared component classes.

**Tech Stack:** static HTML, vanilla JS, Tailwind CSS 3.4 CLI, Lucide icon paths (ISC licence), Inter (Google Fonts).

Spec: `docs/superpowers/specs/2026-12-03-ui-redesign-design.md`

---

## Rules for every task

- **Dangerous commands.** Never run `npm run seed`, `npm start` or `npm run dev` in `backend/`. Never read `backend/.env`; it points at the production database.
- **Browser checks.** Use only the scratch in-memory server: `node /private/tmp/claude-501/-Users-gugan-Downloads-BlueShell-FE-Project--1-/af6e5169-43fe-4488-a3ea-d42e5aaaf013/scratchpad/devserver/start.js`. It serves the API on :5000; the scratch admin is `admin@scratch.local` / `Scratch-Admin-1`. Serve the static files with `python3 -m http.server 8080 --bind 127.0.0.1` from `frontend/`. Kill both servers when you're done.
- **Escaping.** Keep the escaping rules. Every dynamic value in an HTML string goes through `esc()`, URL attributes go through `safeUrl()`, and numbers go through `Number()`/`formatINR()`. `icon()` names and classes are constants and are never user data.
- **Class names.** Never build Tailwind class names by concatenating fragments; the compiler can't see them. Ternaries that pick between full literal class strings are fine.
- **Script hooks.** Keep every id, `data-*` hook and class that a page script reads. When you remove markup, also remove the JS that reads it. No `getElementById(...)` may return `null` and then throw.
- **After any markup change,** run `npm run build:css` at the repo root, and commit `frontend/assets/app.css` with the task.
- **Commits.** Use the given messages. No `Co-Authored-By` line and no mention of AI anywhere. Don't change git config. Don't push.
- **Artifacts.** Delete `.playwright-mcp/` before committing; it's also gitignored in Task 1.

## File map

| File | Responsibility |
|---|---|
| `package.json`, `package-lock.json` (root) | Tailwind CLI tooling only |
| `tailwind.config.js` (root) | Design tokens |
| `styles/app.css` (root) | Tailwind source plus component classes |
| `frontend/assets/app.css` | Compiled CSS (generated, committed) |
| `frontend/assets/icons.js` | `icon()`, `starsHTML()` |
| `frontend/assets/layout.js` | Storefront header, mobile menu, toast container, quick-view shell, footer |
| `frontend/shared.js` | Unchanged logic; restyled renderers |
| `frontend/*.html`, `frontend/*.js` | Page markup and page renderers |

---

### Task 1: Compiled Tailwind and design tokens

**Files:**
- Create: `package.json`, `tailwind.config.js`, `styles/app.css`, `frontend/assets/app.css` (generated)
- Modify: `.gitignore`, and the `<head>` of all 10 `frontend/*.html` files

- [ ] **Step 1: Create `package.json` at the repo root**

```json
{
  "name": "blueshell",
  "private": true,
  "description": "Frontend CSS tooling. The API lives in backend/.",
  "scripts": {
    "build:css": "tailwindcss -c tailwind.config.js -i styles/app.css -o frontend/assets/app.css --minify",
    "watch:css": "tailwindcss -c tailwind.config.js -i styles/app.css -o frontend/assets/app.css --watch"
  },
  "devDependencies": {
    "tailwindcss": "3.4.17"
  }
}
```

Run `npm install` at the repo root. Expected: `node_modules/` and `package-lock.json` are created. `node_modules/` is already gitignored.

- [ ] **Step 2: Create `tailwind.config.js`**

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./frontend/**/*.{html,js}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EEF2FB", 100: "#DCE4F7", 200: "#B9C9EF", 300: "#8FA7E3", 400: "#5F7FD3",
          500: "#3A5FC2", 600: "#2B4BA6", 700: "#233D88", 800: "#1E3370", 900: "#1B2C5C",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
```

`display` is an alias for Inter, so existing `font-display` classes keep working until their pages are restyled.

- [ ] **Step 3: Create `styles/app.css`**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  body { @apply bg-stone-50 font-sans text-stone-900 antialiased; }
  h1, h2, h3, h4 { @apply font-semibold tracking-tight; }
  :focus-visible { @apply outline-none ring-2 ring-brand-500 ring-offset-2 ring-offset-white; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: .01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: .01ms !important;
      scroll-behavior: auto !important;
    }
  }
}

@layer components {
  .container-page   { @apply mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8; }
  .section          { @apply py-12 sm:py-16; }
  .section-heading  { @apply text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl; }
  .eyebrow          { @apply text-xs font-medium uppercase tracking-wider text-stone-500; }

  .btn              { @apply inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50; }
  .btn-sm           { @apply h-9 px-3; }
  .btn-lg           { @apply h-12 px-6 text-base; }
  .btn-primary      { @apply bg-stone-900 text-white hover:bg-stone-800; }
  .btn-secondary    { @apply border border-stone-300 bg-white text-stone-900 hover:bg-stone-50; }
  .btn-ghost        { @apply text-stone-700 hover:bg-stone-100 hover:text-stone-900; }
  .btn-danger       { @apply bg-red-700 text-white hover:bg-red-800; }
  .btn-icon         { @apply inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900; }

  .input            { @apply block h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 transition-colors placeholder:text-stone-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20; }
  textarea.input    { @apply h-auto py-2.5; }
  .label            { @apply mb-1.5 block text-sm font-medium text-stone-700; }

  .card             { @apply rounded-xl border border-stone-200 bg-white; }
  .badge            { @apply inline-flex items-center rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700; }
  .badge-accent     { @apply bg-brand-50 text-brand-700; }
  .badge-success    { @apply bg-emerald-50 text-emerald-700; }
  .badge-warning    { @apply bg-amber-50 text-amber-800; }
  .badge-danger     { @apply bg-red-50 text-red-700; }
  .link             { @apply font-medium text-brand-700 underline-offset-4 hover:underline; }
  .skeleton         { @apply animate-pulse rounded-lg bg-stone-200/70; }
}
```

- [ ] **Step 4: Switch all 10 pages to the compiled CSS**

In every `frontend/*.html`, replace the font `<link>`s, `<script src="https://cdn.tailwindcss.com"></script>` and the inline `<script>tailwind.config = …</script>` block with:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="assets/app.css" />
```

Before deleting any inline config that defines more than `brand` and `fontFamily` (check `admin-dashboard.html` especially), copy those extra keys into `tailwind.config.js`. Also move any inline `<style>` keyframes that pages rely on, such as `fadeIn`, into `styles/app.css`.

- [ ] **Step 5: Add `.playwright-mcp/` to `.gitignore`** (under "Local tooling").

- [ ] **Step 6: Build and verify**

```bash
npm run build:css
grep -l "cdn.tailwindcss.com\|tailwind.config" frontend/*.html   # expected: no output
ls -la frontend/assets/app.css                                    # expected: exists, roughly 30-60 KB
```

Open `index.html`, `shop.html` and `admin-dashboard.html` against the scratch server. They should look like before (colors shift slightly) and the console should have no errors.

- [ ] **Step 7: Commit:** `build(frontend): compile Tailwind and drop the CDN runtime`

---

### Task 2: Shared icons, layout and restyled components

**Files:**
- Create: `frontend/assets/icons.js`, `frontend/assets/layout.js`
- Modify: `frontend/shared.js` (renderers only); every storefront page (`index`, `shop`, `categories`, `deals`, `new-arrivals`, `best-sellers`, `about`, `contact`, `account`), which swaps its inline chrome for slots

- [ ] **Step 1: Create `frontend/assets/icons.js`**

```js
/* icons.js: inline SVG icons (paths from Lucide, ISC licence).
   icon(name, cls) returns a decorative SVG string; give the parent control an aria-label.
   Names and classes are constants written in code, never user data. */
const ICONS = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  "check-circle": '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
  "alert-circle": '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  "chevron-left": '<path d="m15 18-6-6 6-6"/>',
  "chevron-right": '<path d="m9 18 6-6-6-6"/>',
  "chevron-down": '<path d="m6 9 6 6 6-6"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  returns: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  headset: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  "map-pin": '<path d="M20 10c0 5-5.54 10.19-7.4 11.8a1 1 0 0 1-1.2 0C9.54 20.19 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  card: '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
  smartphone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  bank: '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 8 5H4z"/>',
  cash: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  "log-in": '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
  "log-out": '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  filter: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
  tag: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
  sparkles: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
};

function icon(name, cls = "w-5 h-5") {
  const body = ICONS[name];
  if (!body) return "";
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/* Five stars, filled up to the rounded rating, plus a screen-reader label. */
function starsHTML(rating, cls = "w-3.5 h-3.5") {
  const r = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  let out = "";
  for (let i = 0; i < 5; i++) {
    out += i < r
      ? `<svg class="${cls} text-stone-900" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS.star}</svg>`
      : `<svg class="${cls} text-stone-300" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS.star}</svg>`;
  }
  return `<span class="inline-flex items-center gap-0.5">${out}<span class="sr-only">Rated ${r} out of 5</span></span>`;
}
```

- [ ] **Step 2: Create `frontend/assets/layout.js`**

```js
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
```

`#quickview-modal` carries both `hidden` and `flex`. Tailwind emits `.hidden` after `.flex`, so the modal stays hidden until `openProductModal` removes `hidden`. The count badges work the same way.

If `account.html#orders` isn't a real tab hash, check `account.js` and use the hash it supports.

- [ ] **Step 3: Swap the inline chrome for slots on the 9 storefront pages**

In each of `index`, `shop`, `categories`, `deals`, `new-arrivals`, `best-sellers`, `about`, `contact` and `account`:

1. Delete the inline toast container, `<header>…</header>`, mobile menu, quick-view modal and `<footer>…</footer>`.
2. Put `<div id="site-header" data-page="PAGE"></div>` right after `<body>`. PAGE is `shop`, `categories`, `new-arrivals`, `best-sellers` or `deals`; use an empty string for `index`, `about`, `contact` and `account`.
3. Wrap the page content in `<main id="main">…</main>`, and put `<div id="site-footer"></div>` after it.
4. At the end of `<body>`, load the scripts in this order: `assets/icons.js`, `assets/layout.js`, `shared.js`, then the page script.
5. Change `<body class="…">` to a plain `<body>`. The base layer now sets the background and text colors.

- [ ] **Step 4: Restyle the `shared.js` renderers**

Leave the logic alone. Change these:

- **`starString`.** Delete it and replace every call site in `shared.js` and the page scripts with `starsHTML(p.rating)`. It returns HTML, so it must not be inside `esc()`.
- **`toast`.** Restyle it as a white card: `card` plus `shadow-lg`, `flex items-center gap-3 px-4 py-3 text-sm`. Use a leading icon: `check-circle` in `text-emerald-700` for success, `alert-circle` in `text-red-700` for errors, `info` in `text-stone-500` for info. The message stays in a `span` with `textContent`. Keep the timing.
- **`emptyStateHTML`.** Use `icon("bag", "w-6 h-6")` in a `stone-100` circle, a `text-stone-900` title, a `text-stone-500` subtitle, and the action as `btn btn-secondary btn-sm`. Keep the `data-action` hook.
- **`alertHTML`.** Use the badge colors with an icon, as a full-width box: `rounded-lg border px-3 py-2 text-sm`.
- **`productCardHTML`.** Build it like this:
  - **Card:** `group relative flex flex-col`, with no border around the whole card; the image carries the frame.
  - **Image wrapper:** `relative aspect-square overflow-hidden rounded-xl bg-stone-100`. It keeps `data-open-quickview`.
  - **Image:** the `img` uses `group-hover:scale-[1.03] transition duration-500`, plus `loading="lazy"`.
  - **Badge:** top-left. If the product has a discount, show `badge bg-white text-stone-900` with `−N%`, using the ASCII hyphen-minus `-`. Otherwise, if it has a badge, show `badge bg-white`.
  - **Wishlist button:** top-right, `btn-icon h-9 w-9 bg-white/90 shadow-sm z-10`, with `aria-label="Add to wishlist"` or `"Remove from wishlist"`. The heart icon gets `fill-current text-stone-900` when the product is in the wishlist and `text-stone-700` when it isn't. These are literal class strings picked by a ternary.
  - **Quick view:** a `btn btn-secondary btn-sm` at `absolute inset-x-3 bottom-3`, shown on hover with `opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto`. It contains `icon("eye","w-4 h-4")` and the text "Quick view". It must not overlap the wishlist button, which is top-right.
  - **Body:** `pt-3 flex flex-col gap-1 flex-1`. It holds:
    - the eyebrow (category) in `eyebrow`;
    - the name in `text-sm font-medium text-stone-900 line-clamp-2`;
    - the stars (`starsHTML`) with `(N)` in `text-xs text-stone-500`;
    - the price in `text-sm font-semibold`, with the old price in `text-xs text-stone-400 line-through`;
    - `<button data-add-cart class="btn btn-secondary btn-sm mt-2 w-full">Add to cart</button>`.
- **`productListRowHTML`.** Use the same styling in a horizontal `card p-4` layout. The wishlist button shows the heart icon plus the text "Save" or "Saved".
- **`openProductModal`.** Use the new type styles and `starsHTML`. The quantity stepper uses `icon("minus")`/`icon("plus")` buttons with aria-labels, inside a `rounded-lg border border-stone-300` group. Add to cart is `btn btn-primary btn-lg flex-1`, and the wishlist button is `btn-icon h-12 w-12 border border-stone-300` with an aria-label. Keep all `qv-*` ids. Replace the made-up description sentence with `p.description` (escaped) when it exists; otherwise drop the paragraph.
- **Search suggestions.** Use `hover:bg-stone-50`, the `stone` palette, and an empty state of "No products found".
- **`renderUserChip`.** Use `icon("user")`. For guests show "Sign in" (`hidden sm:inline`). When signed in, show the user's first name, escaped. Admin users get `badge badge-accent` "Admin", and the Dashboard link becomes `btn btn-primary btn-sm hidden md:inline-flex`.
- **`skeletonGrid(n)`.** Add this helper; it returns `n` copies of `<div><div class="skeleton aspect-square"></div><div class="skeleton mt-3 h-4 w-3/4"></div><div class="skeleton mt-2 h-4 w-1/3"></div></div>`. Tasks 3 and 4 use it.
- **Mobile menu events.** Clicking `#mobile-menu-overlay` must also close the menu. Add `e.target.closest("#mobile-menu-overlay")` next to the `#mobile-menu-close` check in `initSharedEvents`. Escape should also close it: call `closeMobileMenu()` in the keydown handler.

- [ ] **Step 5: Build, check and commit**

```bash
npm run build:css
for f in frontend/*.js frontend/assets/*.js; do node --check "$f" || echo "FAIL $f"; done
grep -n "starString" frontend/*.js frontend/*.html     # expected: no output
```

Open every storefront page against the scratch server at 1440px and at 390px, and check:
- the header, footer and active nav state;
- the mobile menu opens, and closes from the X button, the overlay and the Escape key;
- the cart and wishlist badges update;
- the wishlist heart works and quick view opens;
- search suggestions appear;
- there are no console errors.

Commit: `feat(frontend): add shared icons, layout and restyled components`

---

### Task 3: Home page

**Files:** Modify `frontend/index.html`, `frontend/home.js`

- [ ] **Step 1: Rebuild `index.html` `<main>` with these sections only, in order:**
  1. **Hero** (`#banner-slider-section`, keep the id):
     - a `container-page pt-6`, with a `relative overflow-hidden rounded-2xl bg-stone-900` frame at `h-[420px] sm:h-[480px]` and the slides inside `#banner-slides`;
     - text bottom-left, white, with a `max-w-md` title, a subtitle and a `btn btn-lg bg-white text-stone-900 hover:bg-stone-100` CTA;
     - `#banner-prev`/`#banner-next` are `btn-icon bg-white/80` with `icon("chevron-left")`/`icon("chevron-right")` and are hidden when there is a single banner;
     - `#banner-dots` are small pills.
  2. **Fallback hero:** when there are no banners, show a static hero with a two-column text and image layout.
     - Title: "Everyday essentials, made to last."
     - CTAs: "Shop now" (`btn-primary btn-lg`) and "Browse categories" (`btn-secondary btn-lg`).
     - Image: one Unsplash image, the existing hero image URL.

     Keep `#banner-slider-section` hidden until banners load, as today.
  3. **Categories** (`#category-section`, `#category-grid`): a `section-heading` "Shop by category" with a `link` "View all" on the right. The grid is `grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4`, with square images (`rounded-xl`) and the name below in `text-sm font-medium`. Drop product counts of 0.
  4. **Featured** (`#featured-grid`): the heading "Featured" with "Shop all" linking to `shop.html`. The grid is `grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10` and shows 8 products. Show 8 `.skeleton` card placeholders until the data loads.
  5. **Promo split:** a `card overflow-hidden` with two columns: an image, and text ("Up to 40% off selected essentials" with a `btn-primary` "Shop deals" linking to `deals.html`).
  6. **Trust row:** 4 columns with `icon("truck")` "Free shipping over ₹999", `icon("shield")` "Secure checkout", `icon("returns")` "7-day returns" and `icon("headset")` "Support, 7 days a week". Each icon sits in a `stone-100` rounded square.

     Before writing the shipping copy, check `calculateShipping` in `shared.js` for the real free-shipping threshold and use that number.
  7. **Newsletter** (`#newsletter-form`, `#newsletter-email`, `#newsletter-message`): a `card` centred `max-w-xl`, with an `.input` and a `btn-primary`.

- [ ] **Step 2: Delete from the page and from `home.js`:**
  - the second hero;
  - the promo tiles;
  - the New Arrivals preview (`#newarrivals-preview-grid`), Best Sellers preview (`#bestsellers-preview-grid`) and Flash Sale (`#flash-grid`, `#flash-countdown`) sections;
  - the countdown timer code;
  - the testimonials (`#testimonials-grid` and the `testimonials` data);
  - the bottom collection banner.

  Featured renders 8 items. Banner slide markup in `home.js` uses the new classes. Autoplay is skipped when `matchMedia("(prefers-reduced-motion: reduce)").matches`. All banner text stays `esc()` and `buttonUrl` stays `safeUrl(…, "shop.html")`.

- [ ] **Step 3: Build, check and commit**
  - Run `npm run build:css` and `node --check frontend/home.js`.
  - Check at 1440px and 390px with the scratch server. The page should be roughly 3,000–3,500px tall at 1440px, with no console errors.
  - Make sure the banner slider works with the 2+ scratch banners. If the scratch server has none, create two via the admin API.
  - Commit: `feat(frontend): redesign home page`

---

### Task 4: Listing pages

**Files:** Modify `frontend/shop.html`, `shop.js`, `categories.html`, `categories.js`, `deals.html`, `deals.js`, `new-arrivals.html`, `new-arrivals.js`, `best-sellers.html`, `best-sellers.js`

- [ ] **Step 1: Shared page head pattern (all five).**
  - Wrap the top in `container-page pt-10 pb-6` and add a breadcrumb in `text-sm text-stone-500`: "Home / Page", where Home links to `index.html`.
  - Add the `h1` in `text-3xl font-semibold tracking-tight` and a one-line `text-stone-500` description.
  - Below that, a toolbar row: the result count on the left (`text-sm text-stone-500`), and the sort `<select class="input w-auto">` plus the grid/list toggle on the right where the page has one. The toggle is a segmented `btn-icon` pair with `icon("grid")`/`icon("list")`, and the active one is `bg-stone-100`.
- [ ] **Step 2: Grids.**
  - Every product grid is `grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4`. On Shop, with the filter column visible, use `lg:grid-cols-3`.
  - Each page script fills its grid with 8 skeleton cards before the first render:

    ```html
    <div><div class="skeleton aspect-square"></div><div class="skeleton mt-3 h-4 w-3/4"></div><div class="skeleton mt-2 h-4 w-1/3"></div></div>
    ```

    Use `skeletonGrid(8)` from `shared.js`, added in Task 2.
- [ ] **Step 3: Shop filters.**
  - **Desktop:** a `w-64 shrink-0` column on the left with plain sections separated by `border-b border-stone-200 py-5`. It holds the headings, radios and checkboxes with `accent-stone-900`, and the price range with `accent-stone-900`.
  - **Mobile:** the column is hidden. A `btn btn-secondary btn-sm` "Filters" button (`icon("filter")`) opens it as a left slide-out panel, with an overlay, a close button and Escape to close. The panel reuses the same filter DOM: toggle classes on the existing container, and don't duplicate inputs, so `shop.js` keeps its listeners.
  - Hide category options with 0 products, and hide the Brand section if there is only one brand.
  - The price range maximum comes from the largest product price, rounded up to the next 1,000, not a fixed 2,00,000.
- [ ] **Step 4: Categories, Deals, New Arrivals, Best Sellers.**
  - Use the same head and grid.
  - **Categories:** the category picker becomes horizontal `badge`-style pill buttons. The active pill is `bg-stone-900 text-white`; inactive pills are `bg-white border border-stone-200`.
  - **Deals:** the coupon cards become `card p-5` with the code in a `font-mono` box, a copy button labelled "Copy" (no icon glyphs), and the description in `text-stone-500`.
  - **All four pages:** no emojis, and no colored banner blocks.
- [ ] **Step 5: Build, check and commit.**
  - Run `npm run build:css` and `node --check` on the 5 page scripts.
  - At 1440px and 390px, check that filters, sort, the grid/list toggle, the category pills and coupon copy all still work, with no console errors.
  - Commit: `feat(frontend): redesign listing pages`

---

### Task 5: Account, About and Contact

**Files:** Modify `frontend/account.html`, `account.js`, `about.html`, `contact.html`, `contact.js`

- [ ] **Step 1: Account, signed out.**
  - Hide the account sidebar. Show only a centred `card max-w-md p-8` auth panel at `mt-16`, with a heading, a subtitle, `.label` + `.input` fields, a full-width `btn btn-primary btn-lg`, and a switch link to register (`link`).
  - Keep every form id and hook `account.js` uses.
  - The signed-in versus signed-out layout switch belongs in `account.js`, wherever it already decides which view to show. Toggle the sidebar's `hidden` class there.
- [ ] **Step 2: Account, signed in.**
  - Use a two-column layout: a `w-60` nav and a content column.
  - The nav items are `flex items-center gap-3 rounded-lg px-3 py-2 text-sm`, with icons `bag` (Cart), `heart` (Wishlist), `package` (Orders), `truck` (Track Order), `user` (Profile) and `log-out` (Sign out). The active item is `bg-stone-100 text-stone-900 font-medium`.
  - Cart rows: image, name, a quantity stepper (`icon("minus")`/`icon("plus")` buttons with aria-labels), the price, and an `icon("trash")` remove button with an aria-label.
  - The summary is a `card p-6` with `dl` rows and a `btn-primary btn-lg w-full` checkout button.
  - **Checkout payment methods** are radio cards: a `label.card` containing a visually hidden radio and `peer-checked:border-stone-900 peer-checked:ring-1 peer-checked:ring-stone-900`. Icons:
    - UPI: `smartphone`
    - Card: `card`
    - Net banking: `bank`
    - COD: `cash`

    No ✓ glyph; the ring shows the selection.
  - **Order status badges:**
    - Pending: `badge-warning`
    - Confirmed/Processing/Shipped: `badge-accent`
    - Delivered: `badge-success`
    - Cancelled: `badge-danger`

    Use literal class strings mapped in an object.
  - Replace every emoji, ✓, ✕ and arrow in `account.html` and `account.js` with icons or text.
- [ ] **Step 3: About.**
  - Use the `container-page` sections: a hero with a heading and paragraph, and a values grid of 4 `card p-6` items with icons `award`, `leaf`, `users` and `message` in `stone-100` squares.
  - Stats shown as numbers without a ★: "4.8/5 average rating".
  - The team grid keeps the images in `frontend/images/team/`, `rounded-xl aspect-square object-cover`.
- [ ] **Step 4: Contact.**
  - Use two columns: a contact info list (icons `mail`, `phone`, `map-pin`, `clock`) and the form in a `card p-6` with `.label`/`.input`/`textarea.input` and a `btn-primary`.
  - Keep the form ids `contact.js` uses.
- [ ] **Step 5: Build, check and commit.**
  - Run `npm run build:css` and `node --check frontend/account.js frontend/contact.js`.
  - With the scratch server, check: signed-out view, register, sign in as `demo@scratch.local` / `Scratch-User-1`, cart quantity change and remove, COD checkout through to the order appearing in Orders, wishlist, profile, and sign out. Then send the contact form.
  - Check at 1440px and 390px, with no console errors.
  - Commit: `feat(frontend): redesign account, about and contact pages`

---

### Task 6: Admin dashboard

**Files:** Modify `frontend/admin-dashboard.html` (including its inline script)

- [ ] **Step 1: Shell.**
  - A fixed `w-64` white sidebar with a `border-r border-stone-200`. It holds "BlueShell Admin" and nav items with icons: `dashboard` Overview, `package` Products, `grid` Categories, `image` Banners, `bag` Orders, `card` Payments, `users` Customers, `message` Messages. Match the tabs that actually exist.
  - The active item is `bg-stone-100 font-medium`.
  - Below `lg`, the sidebar becomes a slide-out panel with a menu button.
  - The top bar shows the current section title, the admin name, a "View store" `btn-secondary btn-sm`, and a sign-out `btn-ghost btn-sm`.
- [ ] **Step 2: Content.**
  - **Stat cards:** `card p-5` with an `eyebrow` label, a `text-2xl font-semibold` value, and an icon in a `stone-100` square.
  - **Tables:** inside a `card overflow-hidden`, using `w-full text-sm`.
    - `thead` is `bg-stone-50 text-left text-xs font-medium uppercase tracking-wider text-stone-500`, with cells `px-4 py-3`.
    - Rows are `border-t border-stone-200`.
    - Row actions are `btn-icon h-8 w-8`, using `icon("pencil")` and `icon("trash")` with aria-labels.
    - Status badges use the badge classes, chosen through a literal mapping.
  - **Forms and modals:** use `.label`/`.input`/`.btn`; modals use `card` styling and an `icon("x")` close button.
  - Replace every emoji and glyph.
  - Keep every id, `data-*` hook and function name the inline script uses. Keep the existing `esc`/`safeUrl` wrapping and the `fieldInput`/`fieldSelect` helpers' escaping.
- [ ] **Step 3: Build, check and commit.**
  - Run `npm run build:css`, then extract the inline script and `node --check` it.
  - Sign in to the scratch server as admin, then open every tab. Create and edit a product, change an order status, and view payments, customers and messages.
  - Check at 1440px and 390px, with no console errors.
  - Commit: `feat(frontend): redesign admin dashboard`

---

### Task 7: Final verification and PR

- [ ] **Step 1: Emoji and glyph scan.** Expected: no output.

```bash
perl -CSD -ne 'print "$ARGV:$.: $_" if /[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B50}\x{2190}-\x{21FF}\x{2039}\x{203A}]/; close ARGV if eof' frontend/*.html $(ls frontend/*.js | grep -v script.js) frontend/assets/*.js
```

- [ ] **Step 2: Remaining checks.**
  - `grep -l cdn.tailwindcss.com frontend/*.html` prints nothing.
  - `npm run build:css` leaves no diff in `frontend/assets/app.css`.
  - `cd backend && npm test` passes 454 tests.
- [ ] **Step 3: Visual pass.**
  - Screenshot every page at 1440px and 390px against the scratch server, and review them for consistency.
  - Fix any leftover `slate-*` styling or off-system colors. To find them, run `grep -o "slate-[0-9]*\|blue-[0-9]*\|amber-[0-9]*" frontend/*.html frontend/*.js`; only the token uses in the spec should remain.
- [ ] **Step 4: Push and open the PR.**
  - Push `feat/ui-redesign` and open a PR into `dev`, with a summary and before/after notes.
  - The PR must not mention AI anywhere.
