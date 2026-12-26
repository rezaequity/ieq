import type { Metadata } from "next";
import "./globals.css";
import { TopNav } from "@/components/layout/TopNav";
import { BrandLogo } from "@/components/ui/BrandLogo";

export const metadata: Metadata = {
  title: "Indonesia Equity Intelligence — Discover. Analyze. Compare. Select.",
  description:
    "Institutional equity research and stock-selection intelligence platform for IDX and global benchmark peers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F5F7FA] text-[#17202D] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:border-[#3973B9] focus:bg-white focus:px-3.5 focus:py-2 focus:text-[12px] focus:font-semibold focus:text-[#172B4D] focus:shadow-lg"
        >
          Lewati ke konten utama
        </a>
        <TopNav />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1440px] px-4 py-6 outline-none lg:px-6">
          {children}
        </main>
        <footer className="mt-10 border-t border-[#E2E8F0] bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-4 text-[11px] text-[#64748B] lg:px-6">
            <div className="flex items-center gap-2">
              <BrandLogo size={18} />
              <span>
                <strong className="font-semibold text-[#172B4D]">Indonesia Equity Intelligence</strong>{" "}
                · GICS Taxonomy Apr-2026 / Oct-2026 (11 Sectors / 25 Industry Groups / 74 Industries / 163 Sub-Industries)
              </span>
            </div>
            <div>
              Decision-support research platform only. Provisional GICS mappings are analyst-derived, not official MSCI/S&amp;P assignments.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
