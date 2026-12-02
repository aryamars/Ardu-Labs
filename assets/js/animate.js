/* ==========================================================
   ARDU-LABS — animate.js
   Animasi global: Lenis smooth scroll + GSAP ScrollTrigger
   + Motion One (hover interaktif) + Sidebar entrance.
   ========================================================== */

(function () {
  "use strict";

  let lenisInstance = null;
  let scrollTriggerRegistered = false;

  function getMotionAnimate() {
    if (typeof Motion !== "undefined" && typeof Motion.animate === "function") {
      return Motion.animate;
    }
    if (typeof motion !== "undefined" && typeof motion.animate === "function") {
      return motion.animate;
    }
    return null;
  }

  /* ── 1. Lenis Smooth Scroll ───────────────────────────── */
  function initLenis() {
    if (lenisInstance || typeof Lenis === "undefined") return lenisInstance;

    lenisInstance = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smooth: true,
      smoothTouch: false,
    });

    if (typeof gsap !== "undefined") {
      gsap.ticker.add((time) => {
        lenisInstance.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    } else {
      function raf(time) {
        lenisInstance.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }

    return lenisInstance;
  }

  /* ── 2. GSAP ScrollTrigger — Heading, Card & Fade-in ──── */
  function initScrollAnimations() {
    if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
      return;
    }

    if (!scrollTriggerRegistered) {
      gsap.registerPlugin(ScrollTrigger);
      scrollTriggerRegistered = true;
    }

    /* 2a. Heading (h1, h2) muncul per kata */
    document.querySelectorAll("main h1, main h2").forEach((heading) => {
      if (heading.dataset.animated === "1") return;
      heading.dataset.animated = "1";

      const rawText = heading.innerText.trim();
      if (!rawText) return;

      const words = rawText.split(/\s+/);
      heading.innerHTML = words
        .map(
          (word) =>
            `<span class="anim-word" style="display:inline-block;overflow:hidden;"><span class="anim-word-inner" style="display:inline-block;">${word}</span></span>`,
        )
        .join(" ");

      const wordSpans = heading.querySelectorAll(".anim-word-inner");
      gsap.set(wordSpans, { y: "100%", opacity: 0 });

      ScrollTrigger.create({
        trigger: heading,
        start: "top 90%",
        once: true,
        onEnter: () => {
          gsap.to(wordSpans, {
            y: "0%",
            opacity: 1,
            duration: 0.65,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform",
          });
        },
      });
    });

    /* 2b. Card di dalam <main> */
    const cardSelector = [
      "main .bg-white.rounded",
      "main .bg-white.rounded-xl",
      "main .bg-white.rounded-2xl",
      "main .bg-white.rounded-lg",
    ].join(", ");

    document.querySelectorAll(cardSelector).forEach((card, index) => {
      if (card.dataset.animated === "1") return;
      card.dataset.animated = "1";

      gsap.set(card, { opacity: 0, y: 32 });

      ScrollTrigger.create({
        trigger: card,
        start: "top 92%",
        once: true,
        onEnter: () => {
          gsap.to(card, {
            opacity: 1,
            y: 0,
            duration: 0.55,
            delay: (index % 4) * 0.08,
            ease: "power2.out",
            clearProps: "transform",
          });
        },
      });
    });

    /* 2c. Elemen .anim-fade-in */
    document.querySelectorAll(".anim-fade-in").forEach((el) => {
      if (el.dataset.animated === "1") return;
      el.dataset.animated = "1";

      gsap.set(el, { opacity: 0, y: 20 });

      ScrollTrigger.create({
        trigger: el,
        start: "top 92%",
        once: true,
        onEnter: () => {
          gsap.to(el, {
            opacity: 1,
            y: 0,
            duration: 0.5,
            ease: "power2.out",
            clearProps: "transform",
          });
        },
      });
    });
  }

  /* ── 3. Sidebar Entrance ──────────────────────────────── */
  function initSidebarAnimation() {
    const sidebar = document.querySelector(".sidebar");
    if (!sidebar) return;

    const avatar = sidebar.querySelector(".avatar");
    const profileTexts = sidebar.querySelectorAll(".profile h3, .profile p");
    const navLinks = sidebar.querySelectorAll(".nav-link");

    if (typeof gsap === "undefined") {
      [avatar, ...profileTexts, ...navLinks].forEach((el) => {
        if (el) el.style.opacity = "1";
      });
      return;
    }

    if (avatar) {
      gsap.killTweensOf(avatar);
      gsap.fromTo(
        avatar,
        { scale: 0.5, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.55,
          ease: "back.out(1.7)",
          clearProps: "transform",
        },
      );
    }

    if (profileTexts.length) {
      gsap.killTweensOf(profileTexts);
      gsap.fromTo(
        profileTexts,
        { x: -20, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.45,
          stagger: 0.08,
          delay: 0.15,
          ease: "power2.out",
          clearProps: "transform",
        },
      );
    }

    if (navLinks.length) {
      gsap.killTweensOf(navLinks);
      gsap.fromTo(
        navLinks,
        { x: -24, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: 0.4,
          stagger: 0.06,
          delay: 0.25,
          ease: "power2.out",
          clearProps: "transform",
        },
      );
    }
  }

  /* ── 4. Motion One — Hover Interaktif ─────────────────── */
  function initMotionHover() {
    const motionAnimate = getMotionAnimate();
    if (!motionAnimate) return;

    const cardSelector = [
      "main .bg-white.rounded",
      "main .bg-white.rounded-xl",
      "main .bg-white.rounded-2xl",
      "main .bg-white.rounded-lg",
    ].join(", ");

    document.querySelectorAll(cardSelector).forEach((card) => {
      if (card.dataset.hoverBound === "1") return;
      card.dataset.hoverBound = "1";
      card.style.willChange = "transform, box-shadow";

      card.addEventListener("mouseenter", () => {
        motionAnimate(
          card,
          { scale: 1.025, y: -4 },
          { duration: 0.2, easing: "ease-out" },
        );
        card.style.boxShadow = "0 20px 40px rgba(37, 99, 235, 0.12)";
      });

      card.addEventListener("mouseleave", () => {
        motionAnimate(
          card,
          { scale: 1, y: 0 },
          { duration: 0.25, easing: "ease-in-out" },
        );
        card.style.boxShadow = "";
      });
    });

    const btnSelector = [
      "button[type=submit]",
      ".bg-blue-600",
      ".bg-indigo-600",
      ".bg-green-600",
      ".bg-red-600",
      ".btn-primary",
    ].join(", ");

    document.querySelectorAll(btnSelector).forEach((btn) => {
      if (btn.dataset.hoverBound === "1") return;
      btn.dataset.hoverBound = "1";
      btn.style.willChange = "transform";

      btn.addEventListener("mouseenter", () => {
        motionAnimate(
          btn,
          { scale: 1.04 },
          { duration: 0.15, easing: "ease-out" },
        );
      });

      btn.addEventListener("mouseleave", () => {
        motionAnimate(
          btn,
          { scale: 1 },
          { duration: 0.2, easing: "ease-in-out" },
        );
      });
    });

    document.querySelectorAll(".nav-link").forEach((link) => {
      if (link.dataset.hoverBound === "1") return;
      link.dataset.hoverBound = "1";

      const spans = link.querySelectorAll("span");
      if (!spans.length) return;

      link.addEventListener("mouseenter", () => {
        motionAnimate(spans, { x: 4 }, { duration: 0.18, easing: "ease-out" });
      });

      link.addEventListener("mouseleave", () => {
        motionAnimate(
          spans,
          { x: 0 },
          { duration: 0.2, easing: "ease-in-out" },
        );
      });
    });
  }
  /* ── 5. Login Page Animations ─────────────────────────── */
  function initLoginPageAnimations() {
    if (typeof gsap === "undefined") return;

    const isLoginPage =
      !document.querySelector(".sidebar") && document.querySelector("form");
    if (!isLoginPage) return;

    const card = document.querySelector(".bg-white.rounded-2xl");
    const logo = document.querySelector(".bg-blue-600.rounded-xl");
    const heading = document.querySelector("h1");
    const formItems = document.querySelectorAll(
      "label, input, button[type=submit], p",
    );

    if (card) {
      gsap.fromTo(
        card,
        { opacity: 0, y: 40, scale: 0.96 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.7,
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
      );
    }
    if (logo) {
      gsap.fromTo(
        logo,
        { scale: 0, rotation: -15, opacity: 0 },
        {
          scale: 1,
          rotation: 0,
          opacity: 1,
          duration: 0.6,
          delay: 0.25,
          ease: "back.out(1.7)",
          clearProps: "transform,opacity",
        },
      );
    }
    if (heading) {
      gsap.fromTo(
        heading,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          delay: 0.45,
          ease: "power2.out",
          clearProps: "transform,opacity",
        },
      );
    }
    if (formItems.length) {
      gsap.fromTo(
        formItems,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.4,
          stagger: 0.06,
          delay: 0.55,
          ease: "power2.out",
          clearProps: "transform,opacity",
        },
      );
    }
  }
  /* ── 6. API Publik untuk script.js ────────────────────── */
  window.initSidebarAnimationPublic = function () {
    initSidebarAnimation();
    initMotionHover();
  };

  window.reinitAnimations = function () {
    initScrollAnimations();
    initMotionHover();
    if (typeof ScrollTrigger !== "undefined") {
      ScrollTrigger.refresh();
    }
  };

  window.initAllAnimations = function () {
    initLenis();
    initScrollAnimations();
    initMotionHover();
    initLoginPageAnimations();
    initSidebarAnimation();
  };

  /* ── 7. Auto-run saat halaman siap ────────────────────── */
  if (document.readyState === "complete") {
    window.initAllAnimations();
  } else {
    window.addEventListener("load", window.initAllAnimations);
  }
})();
