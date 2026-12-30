// Smooth non-flickering page initialization + Camera Spotlight & Custom Arduino Uno Cursor
window.initSidebarAnimationPublic = function () {};
window.initAllAnimations = function () {};

(function initArduinoSpotlightCursor() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__arduSpotlightCursorInit) return;

  const isCoarse =
    window.matchMedia &&
    window.matchMedia("(hover: none), (pointer: coarse)").matches;
  const reducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (isCoarse || reducedMotion) return;

  window.__arduSpotlightCursorInit = true;

  // Compact Arduino Uno PCB icon SVG (hotspot near top-left corner)
  const ARDUINO_UNO_SVG = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="34" height="34" fill="none">
      <g transform="rotate(-12 6 6)">
        <!-- PCB Board -->
        <rect x="4" y="6" width="26" height="20" rx="2.5" fill="#00979D" stroke="#e2f8f8" stroke-width="1"/>
        <!-- USB Type-B port -->
        <rect x="1.5" y="9" width="6" height="6.5" rx="0.8" fill="#cbd5e1" stroke="#475569" stroke-width="0.7"/>
        <!-- DC Barrel Jack -->
        <rect x="2" y="18.5" width="6" height="5.2" rx="0.6" fill="#1e293b" stroke="#0f172a" stroke-width="0.7"/>
        <!-- Reset button -->
        <rect x="9.5" y="8" width="3" height="2.6" rx="0.5" fill="#ef4444" stroke="#f8fafc" stroke-width="0.4"/>
        <!-- Digital pin headers (top) -->
        <rect x="14" y="6.8" width="13.5" height="2" rx="0.4" fill="#0f172a"/>
        <circle cx="15.5" cy="7.8" r="0.45" fill="#fbbf24"/>
        <circle cx="17.8" cy="7.8" r="0.45" fill="#fbbf24"/>
        <circle cx="20.1" cy="7.8" r="0.45" fill="#fbbf24"/>
        <circle cx="22.4" cy="7.8" r="0.45" fill="#fbbf24"/>
        <circle cx="24.7" cy="7.8" r="0.45" fill="#fbbf24"/>
        <circle cx="26.4" cy="7.8" r="0.45" fill="#fbbf24"/>
        <!-- Power & Analog pin headers (bottom) -->
        <rect x="12" y="23.2" width="15.5" height="2" rx="0.4" fill="#0f172a"/>
        <circle cx="13.5" cy="24.2" r="0.45" fill="#fbbf24"/>
        <circle cx="15.8" cy="24.2" r="0.45" fill="#fbbf24"/>
        <circle cx="18.1" cy="24.2" r="0.45" fill="#fbbf24"/>
        <circle cx="20.4" cy="24.2" r="0.45" fill="#fbbf24"/>
        <circle cx="22.7" cy="24.2" r="0.45" fill="#fbbf24"/>
        <circle cx="25.0" cy="24.2" r="0.45" fill="#fbbf24"/>
        <!-- ATmega328P DIP Chip -->
        <rect x="13.5" y="15.2" width="12.5" height="5" rx="0.6" fill="#0f172a" stroke="#334155" stroke-width="0.5"/>
        <line x1="15" y1="17.7" x2="24.5" y2="17.7" stroke="#64748b" stroke-width="0.6" stroke-dasharray="1.4 1.2"/>
        <!-- Crystal Oscillator -->
        <rect x="10.2" y="13.2" width="2.4" height="4.2" rx="1" fill="#e2e8f0"/>
        <!-- Infinity/LED indicator -->
        <circle cx="22.5" cy="11.6" r="1" fill="#22c55e"/>
        <circle cx="25.3" cy="11.6" r="0.9" fill="#facc15"/>
        <text x="14.2" y="12.4" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#ffffff">UNO</text>
      </g>
      <!-- Tiny pointer tip dot for precise clicking -->
      <circle cx="3.5" cy="4.5" r="1.6" fill="#ffffff" stroke="#00979D" stroke-width="0.9"/>
    </svg>
  `;

  function mount() {
    if (!document.body) return;

    document.documentElement.classList.add("has-arduino-cursor");

    const spotlight = document.createElement("div");
    spotlight.className = "cursor-camera-spotlight";
    spotlight.setAttribute("aria-hidden", "true");

    const cursor = document.createElement("div");
    cursor.className = "arduino-uno-cursor";
    cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = `<div class="arduino-uno-cursor-inner">${ARDUINO_UNO_SVG}</div>`;

    document.body.appendChild(spotlight);
    document.body.appendChild(cursor);

    const HOTSPOT_X = 3.5;
    const HOTSPOT_Y = 4.5;

    let targetX = -9999;
    let targetY = -9999;
    let spotX = window.innerWidth / 2;
    let spotY = window.innerHeight / 2;
    let curX = targetX;
    let curY = targetY;
    let active = false;
    let rafId = null;

    function tick() {
      spotX += (targetX - spotX) * 0.16;
      spotY += (targetY - spotY) * 0.16;
      curX += (targetX - curX) * 0.48;
      curY += (targetY - curY) * 0.48;

      spotlight.style.setProperty("--sx", `${spotX}px`);
      spotlight.style.setProperty("--sy", `${spotY}px`);
      cursor.style.transform = `translate3d(${curX - HOTSPOT_X}px, ${curY - HOTSPOT_Y}px, 0)`;

      if (
        Math.abs(targetX - spotX) > 0.3 ||
        Math.abs(targetY - spotY) > 0.3 ||
        Math.abs(targetX - curX) > 0.2 ||
        Math.abs(targetY - curY) > 0.2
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

    const INTERACTIVE_SELECTOR =
      "a, button, input, select, textarea, label, [role='button'], summary";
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
          spotX = targetX;
          spotY = targetY;
          curX = targetX;
          curY = targetY;
          spotlight.classList.add("is-active");
          cursor.classList.add("is-active");
        }

        const isInteractive = Boolean(
          e.target && e.target.closest && e.target.closest(INTERACTIVE_SELECTOR),
        );
        cursor.classList.toggle("is-hover", isInteractive);

        const card =
          e.target && e.target.closest ? e.target.closest(CARD_SELECTOR) : null;
        if (card) {
          if (!card.classList.contains("glass-spotlight-card")) {
            card.classList.add("glass-spotlight-card");
          }
          const rect = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
          card.style.setProperty("--my", `${e.clientY - rect.top}px`);
        }

        ensureLoop();
      },
      { passive: true },
    );

    document.addEventListener("pointerdown", () => {
      cursor.classList.add("is-down");
    });

    document.addEventListener("pointerup", () => {
      cursor.classList.remove("is-down");
    });

    document.addEventListener("pointerleave", () => {
      active = false;
      spotlight.classList.remove("is-active");
      cursor.classList.remove("is-active", "is-hover", "is-down");
    });

    window.addEventListener("blur", () => {
      active = false;
      spotlight.classList.remove("is-active");
      cursor.classList.remove("is-active", "is-hover", "is-down");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
