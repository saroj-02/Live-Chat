"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ui/ThemeProvider";
import { useState, useEffect } from "react";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Prevent hydration mismatch by not rendering until mounted
  if (!mounted) {
    return (
      <button
        className="p-2 rounded-lg bg-[color:var(--input-bg)] text-[color:var(--text-secondary)]"
        title="Toggle theme"
      >
        <Sun className="h-5 w-5" />
      </button>
    );
  }

  return (
    <button
      onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      className="p-3 rounded-xl bg-[color:var(--input-bg)]/50 border border-[color:var(--border-color)] text-[color:var(--text-secondary)] hover:text-blue-500 hover:border-blue-500/30 transition-all active-scale shadow-inner group overflow-hidden relative"
      title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
    >
      <div className="relative z-10">
        {theme === "light" ? (
          <Moon className="h-5 w-5 animate-slideUp" />
        ) : (
          <Sun className="h-5 w-5 animate-slideUp" />
        )}
      </div>
      <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </button>
  );
}

