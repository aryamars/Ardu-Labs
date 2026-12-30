// Smooth non-flickering page initialization + Liquid Glass cursor light motion
window.initSidebarAnimationPublic = function () {};
window.initAllAnimations = function () {};

(function initCursorGlassMotion() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__arduCursorGlassInit) return;

  const isCoarse =
    window.matchMedia &&
    window.matchMedia("(hover: none), (pointer: coarse)").matches;
  const reducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (isCoarse || reducedMotion) return;

  window.__arduCursorGlassInit = true;

  function mount() {
    if (!document.body) return;

    const glow = document.createElement("div");
    glow.className = "cursor-glass-glow";
    glow.setAttribute("aria-hidden", "true");

    const lens = document.createElement("div");
    lens.className = "cursor-glass-lens";
    lens.setAttribute("aria-hidden", "true");

    document.body.appendChild(glow);
    document.body.appendChild(lens);

    const GLOW_HALF = 220;
    const LENS_HALF = 55;

    let targetX = -9999;
    let targetY = -9999;
    let glowX = targetX;
    let glowY = targetY;
    let lensX = targetX;
    let lensY = targetY;
    let active = false;
    let rafId = null;

    function tick() {
      glowX += (targetX - glowX) * 0.14;
      glowY += (targetY - glowY) * 0.14;
      lensX += (targetX - lensX) * 0.28;
      lensY += (targetY - lensY) * 0.28;

      glow.style.transform = `translate3d(${glowX - GLOW_HALF}px, ${glowY - GLOW_HALF}px, 0)`;
      lens.style.transform = `translate3d(${lensX - LENS_HALF}px, ${lensY - LENS_HALF}px, 0)`;

      if (
        Math.abs(targetX - glowX) > 0.25 ||
        Math.abs(targetY - glowY) > 0.25
      ) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    function ensureLoop() {
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    }

    const CARD_SELECTOR =
      "main .bg-white.rounded-xl, main .bg-white.rounded-2xl, main .bg-white.rounded-lg, #subjectCardsGrid button";

    document.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") {
          return;
        }
        targetX = e.clientX;
        targetY = e.clientY;

        if (!active) {
          active = true;
          glowX = targetX;
          glowY = targetY;
          lensX = targetX;
          lensY = targetY;
          glow.classList.add("is-active");
          lens.classList.add("is-active");
        }

        ensureLoop();

        const card = e.target && e.target.closest ? e.target.closest(CARD_SELECTOR) : null;
        if (card) {
          if (!card.classList.contains("glass-spotlight-card")) {
            card.classList.add("glass-spotlight-card");
          }
          const rect = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
          card.style.setProperty("--my", `${e.clientY - rect.top}px`);
        }
      },
      { passive: true },
    );

    document.addEventListener("pointerleave", () => {
      active = false;
      glow.classList.remove("is-active");
      lens.classList.remove("is-active");
    });

    window.addEventListener("blur", () => {
      active = false;
      glow.classList.remove("is-active");
      lens.classList.remove("is-active");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
