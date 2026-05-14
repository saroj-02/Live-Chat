"use client";

import { SignIn } from "@clerk/nextjs";
import { useTheme } from "@/components/ui/ThemeProvider";
import { Moon, Sun } from "lucide-react";

function SignInContent() {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[color:var(--chat-bg)] relative">
      {/* Theme Toggle - More visible button */}
      <div className="absolute top-4 right-4 z-50 flex items-center gap-2">
        <button
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className="p-2 rounded-lg bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors border border-gray-300 dark:border-gray-600"
          title={`Switch to ${isDark ? "light" : "dark"} mode`}
        >
          {isDark ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </button>
      </div>
      <SignIn 
        appearance={{
          elements: {
            rootBox: {
              boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
              borderRadius: "12px",
            },
            card: {
              backgroundColor: isDark ? "rgb(30, 41, 59)" : "rgb(255, 255, 255)",
              border: isDark ? "1px solid rgb(51, 65, 85)" : "1px solid rgb(203, 213, 225)",
            },
            headerTitle: {
              color: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
            },
            headerSubtitle: {
              color: isDark ? "rgb(148, 163, 184)" : "rgb(71, 85, 105)",
            },
            socialButtonsBlockButton: {
              backgroundColor: isDark ? "rgb(51, 65, 85)" : "rgb(241, 245, 249)",
              color: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
              border: isDark ? "none" : "1px solid rgb(203, 213, 225)",
            },
            socialButtonsBlockButtonIcon: {
              color: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
            },
            formFieldLabel: {
              color: isDark ? "rgb(148, 163, 184)" : "rgb(71, 85, 105)",
            },
            formFieldInput: {
              backgroundColor: isDark ? "rgb(51, 65, 85)" : "rgb(241, 245, 249)",
              color: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
              border: isDark ? "none" : "1px solid rgb(203, 213, 225)",
            },
            formButtonPrimary: {
              backgroundColor: "rgb(59, 130, 246)",
            },
            footerActionLink: {
              color: "rgb(59, 130, 246)",
            },
            footer: {
              backgroundColor: isDark ? "rgb(15, 23, 42)" : "rgb(248, 250, 252)",
            },
            dividerLine: {
              backgroundColor: isDark ? "rgb(51, 65, 85)" : "rgb(203, 213, 225)",
            },
            dividerText: {
              color: isDark ? "rgb(148, 163, 184)" : "rgb(71, 85, 105)",
            },
          },
          variables: {
            colorPrimary: "rgb(59, 130, 246)",
            colorBackground: isDark ? "rgb(30, 41, 59)" : "rgb(255, 255, 255)",
            colorInputBackground: isDark ? "rgb(51, 65, 85)" : "rgb(241, 245, 249)",
            colorInputText: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
            colorText: isDark ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)",
            colorTextSecondary: isDark ? "rgb(148, 163, 184)" : "rgb(71, 85, 105)",
          },
        }}
      />
    </div>
  );
}

export default function SignInPage() {
  return <SignInContent />;
}

