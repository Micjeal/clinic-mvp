"use client";

import { useEffect } from "react";

export function HeaderScrollState() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const update = () => {
      const hasDarkHero = Boolean(document.querySelector(".home-hero--strip"));
      header.dataset.scrolled = hasDarkHero && window.scrollY <= 36 ? "false" : "true";
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return null;
}
