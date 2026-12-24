"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

export default function AppearanceSettingsCard() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = !mounted || resolvedTheme === "dark";

  const handleToggle = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-body-semibold text-light-1">Dark theme</h2>
          <p className="text-small-regular text-gray-500">
            Switch between dark and light appearance across the app.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          aria-label="Toggle dark theme"
          disabled={!mounted}
          onClick={handleToggle}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 focus:ring-offset-dark-1 disabled:cursor-not-allowed disabled:opacity-60 ${
            isDark ? "bg-primary-500" : "bg-dark-4"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-light-1 transition-transform ${
              isDark ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </section>
  );
}
