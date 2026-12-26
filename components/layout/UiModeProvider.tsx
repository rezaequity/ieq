"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { LayoutDashboard, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

export type UiMode = "v1" | "v2";

const STORAGE_KEY = "ieq_ui_mode_v1";

interface UiModeContextValue {
  mode: UiMode;
  isTerminal: boolean;
  setMode: (next: UiMode) => void;
  toggleMode: () => void;
}

const UiModeContext = createContext<UiModeContextValue>({
  mode: "v1",
  isTerminal: false,
  setMode: () => {},
  toggleMode: () => {},
});

export function useUiMode() {
  return useContext(UiModeContext);
}

export function UiModeProvider({
  children,
  initialMode = "v1",
}: {
  children: ReactNode;
  initialMode?: UiMode;
}) {
  const [mode, setModeState] = useState<UiMode>(initialMode);

  // Sync URL override (?ui=v1|v2) or localStorage preference safely post-mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlMode = params.get("ui");
      if (urlMode === "v1" || urlMode === "v2") {
        setModeState(urlMode);
        window.localStorage.setItem(STORAGE_KEY, urlMode);
        document.cookie = `ieq_ui_mode=${urlMode}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.dataset.uiMode = urlMode;
        return;
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "v1" || saved === "v2") {
        if (saved !== initialMode) {
          setModeState(saved);
          document.cookie = `ieq_ui_mode=${saved}; path=/; max-age=31536000; samesite=lax`;
        }
        document.documentElement.dataset.uiMode = saved;
      } else {
        document.documentElement.dataset.uiMode = initialMode;
      }
    } catch {
      document.documentElement.dataset.uiMode = initialMode;
    }
  }, [initialMode]);

  const setMode = useCallback((next: UiMode) => {
    setModeState(next);
    document.documentElement.dataset.uiMode = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = `ieq_ui_mode=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === "v1" ? "v2" : "v1");
  }, [mode, setMode]);

  return (
    <UiModeContext.Provider
      value={{
        mode,
        isTerminal: mode === "v2",
        setMode,
        toggleMode,
      }}
    >
      {children}
    </UiModeContext.Provider>
  );
}

export function UiModeSwitcher({
  compact = false,
  fullWidth = false,
  className,
}: {
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}) {
  const { mode, setMode } = useUiMode();

  return (
    <div
      role="radiogroup"
      aria-label="Pilih versi tampilan UI IEQ Intelligence"
      className={cn(
        "inline-flex items-center rounded-[9px] border border-[#E5E7EB] bg-[#F3F4F6] p-0.5",
        fullWidth && "grid w-full grid-cols-2",
        className
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={mode === "v1"}
        onClick={() => setMode("v1")}
        title="Versi 1: Research Dashboard (default)"
        className={cn(
          "ieq-press inline-flex items-center justify-center gap-1.5 rounded-[7px] font-semibold transition-colors",
          compact ? "min-h-[30px] px-2 py-1 text-[11px]" : "min-h-[32px] px-2.5 py-1 text-[11.5px]",
          mode === "v1"
            ? "bg-white text-[#111827] shadow-2xs"
            : "text-[#6B7280] hover:text-[#111827]"
        )}
      >
        <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? "v1" : "v1 Dashboard"}</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === "v2"}
        onClick={() => setMode("v2")}
        title="Versi 2: Terminal Mode (padat & operasional)"
        className={cn(
          "ieq-press inline-flex items-center justify-center gap-1.5 rounded-[7px] font-semibold transition-colors",
          compact ? "min-h-[30px] px-2 py-1 text-[11px]" : "min-h-[32px] px-2.5 py-1 text-[11.5px]",
          mode === "v2"
            ? "bg-white text-[#2563EB] shadow-2xs"
            : "text-[#6B7280] hover:text-[#111827]"
        )}
      >
        <Terminal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? "v2" : "v2 Terminal"}</span>
      </button>
    </div>
  );
}
