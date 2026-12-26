"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ==========================================================================
   1. Button Primitive (Opsi E Nordic Fintech + Emil Kowalski Tactile Press)
   ========================================================================== */
export type ButtonVariant = "primary" | "dark" | "secondary" | "ghost" | "success" | "danger";
export type ButtonSize = "xs" | "sm" | "md";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-[#2563EB] text-white border border-transparent hover:bg-[#1D4ED8] shadow-xs",
  dark: "bg-[#0B1221] text-white border border-transparent hover:bg-[#1E293B] shadow-xs",
  secondary:
    "bg-white text-[#0B1221] border border-[#E6ECF5] hover:border-[#2563EB]/45 hover:text-[#2563EB] shadow-2xs",
  ghost: "bg-transparent text-[#475569] border border-transparent hover:bg-[#EFF3F9] hover:text-[#0B1221]",
  success: "bg-[#059669] text-white border border-transparent hover:bg-[#047857] shadow-xs",
  danger: "bg-[#E11D48] text-white border border-transparent hover:bg-[#BE123C] shadow-xs",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "px-2.5 py-1 text-[11px] rounded-lg gap-1",
  sm: "px-3 py-1.5 text-[11.5px] rounded-[9px] gap-1.5",
  md: "px-4 py-2 text-[12.5px] rounded-[10px] gap-1.5",
};

export function Button({
  variant = "secondary",
  size = "sm",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={cn(
        "ieq-press inline-flex items-center justify-center font-semibold whitespace-nowrap disabled:pointer-events-none disabled:opacity-45",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...props}
    />
  );
}

/* ==========================================================================
   2. Card, CardHeader & SectionHeader Primitives
   ========================================================================== */
export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={cn("ieq-card overflow-hidden", className)}>{children}</section>;
}

export function CardHeader({
  title,
  subtitle,
  right,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] px-4 py-3.5 sm:px-5",
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="font-display text-[15.5px] font-extrabold tracking-[-0.02em] text-[#0B1221]">
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-[11.5px] text-[#64748B]">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[25px]">
          {title}
        </h1>
        {subtitle && <div className="mt-1 text-[12px] text-[#64748B]">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ==========================================================================
   3. Trust Scaffolding — CitationBadge & HITL ApprovalBanner (AI UX Playground)
   ========================================================================== */
export function CitationBadge({
  source,
  asOf,
  status = "verified",
  className,
}: {
  source: string;
  asOf?: string | null;
  status?: "verified" | "provisional" | "manual";
  className?: string;
}) {
  const tone =
    status === "verified"
      ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]"
      : status === "provisional"
        ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
        : "border-[#E6ECF5] bg-[#F8FAFD] text-[#475569]";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold whitespace-nowrap",
        tone,
        className
      )}
    >
      <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{source}</span>
      {asOf && <span className="font-mono text-[10px] opacity-80 tabular-nums">· {asOf}</span>}
    </span>
  );
}

export function ApprovalBanner({
  title,
  summary,
  actions,
  className,
}: {
  title: string;
  summary: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[12px] text-[#1E3A8A]",
        className
      )}
    >
      <div className="min-w-0">
        <div className="font-display font-bold text-[#1D4ED8]">{title}</div>
        <div className="mt-0.5 text-[11.5px] text-[#334155]">{summary}</div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ==========================================================================
   4. Accessible Interruptible ModalShell (ESC + Backdrop + ARIA)
   ========================================================================== */
export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-xl",
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1221]/45 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white text-[#0B1221] shadow-2xl",
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-[16px] font-extrabold text-[#0B1221]">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-[11.5px] text-[#64748B]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] text-[#64748B] transition-colors hover:bg-[#F6F8FC] hover:text-[#0B1221]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F1F5F9] bg-[#F8FAFD] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   5. Lightweight Accessible Toast Feedback System (Low-Friction Feedback Pattern)
   ========================================================================== */
export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: "success" | "error" | "info";
}

interface ToastContextValue {
  pushToast: (msg: Omit<ToastMessage, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (msg: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...msg, id }]);
      setTimeout(() => dismiss(id), 4500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifikasi sistem"
          className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
        >
          {toasts.map((t) => {
            const Icon =
              t.tone === "success" ? CheckCircle2 : t.tone === "error" ? AlertCircle : Info;
            const iconColor =
              t.tone === "success"
                ? "text-[#059669]"
                : t.tone === "error"
                  ? "text-[#E11D48]"
                  : "text-[#2563EB]";
            return (
              <div
                key={t.id}
                role="status"
                className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[#E6ECF5] bg-white px-3.5 py-3 text-[12px] text-[#0B1221] shadow-lg"
              >
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconColor)} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[#0B1221]">{t.title}</div>
                  {t.description && (
                    <div className="mt-0.5 text-[11px] text-[#64748B]">{t.description}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Tutup notifikasi"
                  className="rounded p-0.5 text-[#94A3B8] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}
