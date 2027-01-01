"use client";

import { Moon, Snowflake, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const eventName = "cortex-theme-change";

function subscribe(update: () => void) {
  window.addEventListener(eventName, update);
  return () => window.removeEventListener(eventName, update);
}

export function useSnowBackground() {
  const snowy = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.snow === "on",
    () => false,
  );
  const toggle = () => {
    const next = document.documentElement.dataset.snow === "on" ? "off" : "on";
    document.documentElement.dataset.snow = next;
    try {
      localStorage.setItem("cortex-snow", next);
    } catch {
      /* Keep current tab preference. */
    }
    window.dispatchEvent(new Event(eventName));
  };
  return { snowy, toggle };
}

export function ThemeToggle({ snow = false }: { snow?: boolean } = {}) {
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
  const { snowy, toggle: toggleSnow } = useSnowBackground();
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  const themeButton = (
    <button
      className="theme-toggle"
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        const theme =
          document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = theme;
        try {
          localStorage.setItem("cortex-theme", theme);
        } catch {
          /* Theme still applies for this page. */
        }
        window.dispatchEvent(new Event(eventName));
      }}
    >
      {dark ? (
        <Sun size={18} aria-hidden="true" />
      ) : (
        <Moon size={18} aria-hidden="true" />
      )}
    </button>
  );
  if (!snow) return themeButton;
  return (
    <span className="theme-controls">
      {themeButton}
      <button
        type="button"
        className="theme-toggle snow-toggle"
        aria-label="Snow background"
        aria-pressed={snowy}
        title={snowy ? "Turn snow background off" : "Turn snow background on"}
        onClick={toggleSnow}
      >
        <Snowflake size={18} aria-hidden="true" />
      </button>
    </span>
  );
}
