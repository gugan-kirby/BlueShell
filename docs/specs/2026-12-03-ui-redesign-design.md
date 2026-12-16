# UI Redesign: Clean Minimal Retail

- Date: 2026-12-03
- Status: Approved
- Scope: all 10 frontend pages (storefront and admin)

## Problem

The frontend looks unfinished. It has emoji icons, the generic Tailwind blue look, and a second display font. The home page is about 8,000px tall and repeats the same products in four sections (Featured, New Arrivals, Best Sellers, Flash Sale). It also has a fake countdown timer and hardcoded named testimonials.

Signed-out visitors on the account page see a sidebar with Cart, Orders and Track Order next to an off-centre sign-in form.

Every page also loads Tailwind from `cdn.tailwindcss.com`, which is a development-only runtime. Each page repeats the Tailwind config, the header and the footer.

## Goals

- A clean, minimal retail look: warm neutrals, near-black text, one deep blue accent, and product photos as the main visual.
- No emojis or text glyphs used as icons anywhere (★ ✕ ✓ → ‹ › and similar). Use SVG line icons instead.
- One shared design layer: compiled CSS, one config, one icon set, and one header and footer.
- Better UX on the home, listing, account and admin pages, as described below.
- Accessibility: visible focus, labelled icon buttons, WCAG AA contrast, `prefers-reduced-motion`.

## Non-goals

- No framework migration. The pages stay static HTML with vanilla JS.
- No changes to API calls, auth, cart, order or payment logic, or the backend.
- No new features, such as product detail pages or reviews.

## Architecture

Repo-root tooling. It sits outside `frontend/`, so Cloudflare's asset upload never ships it:

| Path | Purpose |
|---|---|
| `package.json` | devDependency `tailwindcss@3.4.17`; scripts `build:css` and `watch:css` |
| `tailwind.config.js` | Design tokens. Content globs are `frontend/**/*.{html,js}`. |
| `styles/app.css` | Source: Tailwind layers plus `@layer components` classes |
| `frontend/assets/app.css` | Compiled, minified output, **committed**, so deploys need no build step |

Shared frontend modules. They load in this order on every page, before page scripts:

1. `frontend/assets/icons.js`. `icon(name, cls)` returns an inline SVG string: Lucide paths (ISC licence), `stroke="currentColor"`, `aria-hidden="true"`. It also provides `starsHTML(rating)`, which returns five SVG stars plus an `sr-only` text label.
2. `frontend/assets/layout.js`. It renders synchronously into `<div id="site-header" data-page="shop"></div>` and `<div id="site-footer"></div>`. Output: the header, mobile menu, toast container, quick-view modal shell and footer. It keeps every id and class that `shared.js` relies on:
   - `global-search`, `search-wrap`, `search-suggestions`
   - `mobile-menu`, `mobile-menu-toggle`, `mobile-menu-close`
   - `toast-container`
   - `quickview-modal`, `quickview-overlay`, `quickview-close`, `quickview-body`
   - the `.cart-count` and `.wishlist-count` classes
   - the `header a[href="account.html"]` user link
   - the active nav state from `data-page`
3. `frontend/shared.js`. The logic is unchanged. Only its HTML renderers are restyled: product card, list row, toast, empty state, alert, quick view, search suggestions and user chip. `starString` is replaced by `starsHTML`.

`admin-dashboard.html` keeps its own app shell (sidebar and top bar) but uses the same CSS, icons and components.

### Rules

- Every dynamic value in HTML strings still goes through `esc()`, and every URL attribute through `safeUrl()`.
- Never build class names from fragments, such as `"bg-" + color`. Tailwind's scanner cannot see them. Use full literal class names.
- Ids and hooks used by the page scripts (`home.js`, `shop.js`, `account.js` and so on) must keep working. If markup is removed, remove the matching JS too. Don't leave a lookup that returns `null` and throws.

## Visual system

| Token | Value |
|---|---|
| Page background | `stone-50` (#FAFAF9) |
| Surfaces | white, 1px `stone-200` border, `rounded-xl` (cards) / `rounded-lg` (controls), shadow only on overlays |
| Text | `stone-900` primary, `stone-600` body, `stone-500` muted |
| Accent (`brand`) | 50 #EEF2FB · 100 #DCE4F7 · 200 #B9C9EF · 300 #8FA7E3 · 400 #5F7FD3 · 500 #3A5FC2 · 600 #2B4BA6 · 700 #233D88 · 800 #1E3370 · 900 #1B2C5C |
| Primary button | `stone-900` background, white text. Hover `stone-800`. |
| Accent usage | links, focus rings (`ring-brand-500`), sale price, active nav and filters only |
| Success / danger | `emerald-700` / `red-700` text on `-50` backgrounds, for alerts and statuses only |
| Font | Inter 400/500/600/700, from Google Fonts. Headings `font-semibold tracking-tight`. Sora is removed. |
| Container | `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8` |
| Spacing | Sections `py-16` (`py-12` on mobile); grids `gap-6` |

Component classes in `styles/app.css`:
- Buttons: `.btn` with `.btn-primary`, `.btn-secondary` (white, bordered) and `.btn-ghost`; sizes `.btn-sm` and `.btn-lg`; `.btn-icon` for square icon buttons.
- Forms: `.input` (also used for select and textarea) and `.label`.
- Containers and text: `.card`, `.badge` (neutral) and `.badge-accent`, `.link`, `.container-page`, `.section-heading`.
- Loading and focus: `.skeleton` (pulse, reduced-motion aware), plus a global `:focus-visible` ring.

## Page designs

**Header (all storefront pages):**
- Desktop has three zones: logo, primary nav (Shop, Categories, New Arrivals, Best Sellers, Deals) and search. Account, wishlist and cart are icon buttons with count badges. About and Contact move to the footer.
- On mobile, the nav and search go into a slide-out menu.
- The header is sticky and white with a bottom border.

**Footer:** a light (`stone-100`) footer with columns for Shop, Help (Track order, Contact) and Company (About), plus the copyright.

**Home (`index.html`, `home.js`):**
- Sections, in order:
  1. A hero from the banners API. One static slide, or a simple slider with SVG arrows when there are several. No autoplay when reduced motion is set.
  2. A category row.
  3. "Featured": one 8-product grid.
  4. One promo split linking to Deals.
  5. A trust row with SVG icons (shipping, secure payment, returns, support).
  6. Newsletter signup.
- Removed:
  - the second hero;
  - the New Arrivals, Best Sellers and Flash Sale preview grids (the pages are linked instead);
  - the countdown;
  - the testimonials;
  - the extra promo tiles.

  Remove their code from `home.js` as well.

**Listing pages:**
- Pages: Shop, Categories, Deals, New Arrivals and Best Sellers.
- They share a page heading, a result count and sort, and the product grid: 2 columns on mobile, 3 on tablet, 4 on desktop.
- The Shop filters sit in a left column on desktop and in a slide-out panel on mobile.
- Categories with zero products are hidden from the filters.
- Grids show skeleton cards while loading.

**Product card:**
- A square image with `object-cover`.
- The wishlist heart icon button is top-right.
- One badge at most: discount, otherwise the product badge.
- Then the category eyebrow, the name (two lines, clamped), SVG stars with the review count, and the price with any old price struck through.
- A full-width secondary "Add to cart" button.
- Quick view opens from an image overlay button. The overlay must not cover the heart.

**Account (`account.html`, `account.js`):**
- **Signed out:** only a centred auth card. Sign-in and register switch inside the card, and the sidebar is hidden.
- **Signed in:** a left nav (Cart, Wishlist, Orders, Track Order, Profile, Sign out) with a content panel.
- **Checkout:** payment methods are radio cards with SVG icons. Order statuses use the success/danger tokens.

**About and Contact:** restyled with the same components, with SVG icons in place of emojis.

**Admin (`admin-dashboard.html`):**
- A sidebar nav with icons and a top bar showing the page title and the admin user.
- Stat cards, and tables with consistent padding and sticky headers.
- Forms and modals use `.input`/`.btn`, with status badges.
- No marketing styling.

## Verification

- `npm run build:css` succeeds, and `frontend/assets/app.css` is committed.
- No page references `cdn.tailwindcss.com`.
- An emoji/glyph scan of `frontend/*.html` and `frontend/*.js` (excluding `script.js`, which no page loads) finds no matches in `[\x{1F300}-\x{1FAFF}\x{2600}-\x{27BF}\x{2B50}\x{2190}-\x{21FF}\x{2039}\x{203A}]`. The `₹` sign is allowed.
- `node --check` passes on every changed JS file, and `cd backend && npm test` still gives 454 passing.
- Browser check against the scratch in-memory server only, never `backend/.env`:
  - every page at 1440px and 390px, with no console errors;
  - add to cart, wishlist, quick view, search suggestions, sign in, checkout (COD), and every admin tab.
