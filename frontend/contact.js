/* =============================================================
   contact.js — Contact page logic
============================================================= */

async function handleContactSubmit(e) {
  e.preventDefault();
  const name    = document.getElementById("contact-name").value.trim();
  const email   = document.getElementById("contact-email").value.trim();
  const subject = document.getElementById("contact-subject").value.trim();
  const message = document.getElementById("contact-message").value.trim();
  const msgEl   = document.getElementById("contact-form-message");

  if (!name || !email || !subject || !message) {
    msgEl.innerHTML = alertHTML("Please fill in all fields.", "error");
    return;
  }
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email)) {
    msgEl.innerHTML = alertHTML("Please enter a valid email address.", "error");
    return;
  }

  const btn = document.getElementById("contact-submit-btn");
  btn.disabled = true;
  btn.textContent = "Sending...";

  if (USE_API) {
    const result = await apiSendContact(name, email, subject, message);
    if (result) {
      msgEl.innerHTML = alertHTML("Thanks for reaching out! We'll get back to you within 24 hours.", "success");
      document.getElementById("contact-form").reset();
    } else {
      msgEl.innerHTML = alertHTML(apiErrorMessage("Failed to send message. Please try again."), "error");
    }
  } else {
    await new Promise((r) => setTimeout(r, 1200));
    msgEl.innerHTML = alertHTML("Thanks for reaching out! We'll get back to you within 24 hours.", "success");
    document.getElementById("contact-form").reset();
  }

  btn.disabled = false;
  btn.textContent = "Send Message";
}

/* ---------------------------------------------------------
   FAQ ACCORDION
--------------------------------------------------------- */
function initFAQ() {
  document.querySelectorAll("[data-faq-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const panel = document.getElementById(btn.dataset.faqToggle);
      if (!panel) return;
      const isOpen = !panel.classList.contains("hidden");
      // close all
      document.querySelectorAll("[data-faq-panel]").forEach((p) => p.classList.add("hidden"));
      document.querySelectorAll("[data-faq-icon]").forEach((i) => i.classList.remove("rotate-180"));
      document.querySelectorAll("[data-faq-toggle]").forEach((b) => b.setAttribute("aria-expanded", "false"));
      // open this one if was closed
      if (!isOpen) {
        panel.classList.remove("hidden");
        btn.setAttribute("aria-expanded", "true");
        btn.querySelector("[data-faq-icon]").classList.add("rotate-180");
      }
    });
  });
}

/* ---------------------------------------------------------
   INIT
--------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  await loadProductsFromAPI();
  await syncWishlistFromAPI();
  initSharedEvents();
  document.querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, el.dataset.iconClass || "w-5 h-5");
  });
  initFAQ();

  const form = document.getElementById("contact-form");
  if (form) form.addEventListener("submit", handleContactSubmit);
});
