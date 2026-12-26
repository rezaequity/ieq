import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { AppSidebarShell } from "@/components/layout/AppSidebarShell";
import { UiModeProvider, type UiMode } from "@/components/layout/UiModeProvider";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ToastProvider } from "@/components/ui/UiKit";

export const metadata: Metadata = {
  title: "IEQ Intelligence — Indonesia Equity Research OS",
  description:
    "Institutional equity research and stock-selection intelligence platform for IDX and global benchmark peers.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const initialUiMode: UiMode =
    cookieStore.get("ieq_ui_mode")?.value === "v2" ? "v2" : "v1";

  return (
    <html lang="id" data-ui-mode={initialUiMode}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700&family=Geist+Mono:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F6F8FC] text-[#0B1221] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:border focus:border-[#2563EB] focus:bg-white focus:px-3.5 focus:py-2 focus:text-[12px] focus:font-semibold focus:text-[#0B1221] focus:shadow-lg"
        >
          Lewati ke konten utama
        </a>
        <UiModeProvider initialMode={initialUiMode}>
          <ToastProvider>
            <AppSidebarShell>
              <main
                id="main-content"
                tabIndex={-1}
                className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 outline-none sm:px-6 lg:px-7 lg:py-6"
              >
                {children}
              </main>
              <footer className="mt-8 border-t border-[#E6ECF5] bg-white/80">
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-[11px] text-[#64748B] sm:px-6 lg:px-7">
                  <div className="flex items-center gap-2">
                    <BrandLogo size={18} />
                    <span>
                      <strong className="font-display font-bold text-[#0B1221]">IEQ Intelligence</strong>{" "}
                      · GICS Taxonomy (11 Sectors / 25 Industry Groups / 74 Industries / 163 Sub-Industries)
                    </span>
                  </div>
                  <div>
                    Decision-support research platform only. Provisional GICS mappings are analyst-derived, not official MSCI/S&amp;P assignments.
                  </div>
                </div>
              </footer>
            </AppSidebarShell>
          </ToastProvider>
        </UiModeProvider>
      </body>
    </html>
  );
}
