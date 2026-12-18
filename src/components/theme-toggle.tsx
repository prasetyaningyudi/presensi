"use client";

import { useSyncExternalStore } from "react";

function getSnapshot() {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerSnapshot() {
  return "dark" as const;
}

let listeners: Array<() => void> = [];

function subscribe(callback: () => void) {
  listeners.push(callback);
  const onThemeChange = () => callback();
  window.addEventListener("themechange", onThemeChange);
  return () => {
    listeners = listeners.filter((l) => l !== callback);
    window.removeEventListener("themechange", onThemeChange);
  };
}

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <button
      type="button"
      data-theme-toggle
      aria-label={theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
      className={`btn-secondary !px-2.5 !py-1.5 text-xs ${className}`}
    >
      {theme === "dark" ? "Terang" : "Gelap"}
    </button>
  );
}
