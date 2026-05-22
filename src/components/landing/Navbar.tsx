"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronDown, Menu, X } from "lucide-react";
import OnlineUsersBadge from "@/components/landing/OnlineUsersBadge";

const PRIMARY_TASK_ITEMS: Array<{ label: string; href: string }> = [
  { label: "Hisseleri Karşılaştır", href: "/tools?mode=compare" },
  { label: "Analizleri İncele", href: "/tools" },
  { label: "Portföy Keşfet", href: "/tools?mode=discover" },
];

const SECONDARY_NAV_ITEMS: Array<{ label: string; href: string; finLab?: boolean }> = [
  { label: "Haberler", href: "/haberler" },
  { label: "FinLab", href: "/finlab", finLab: true },
];

const ABOUT_MENU_ITEMS = [
  { label: "BİZ NASIL ÇALIŞIYORUZ", href: "/nasil-calisiyoruz" },
  { label: "MISYON & VİZYON", href: "/hakkimizda/misyon-vizyon" },
  { label: "FELSEFE", href: "/hakkimizda/felsefe" },
  { label: "YOL HARİTASI", href: "/hakkimizda/yol-haritasi" },
  { label: "TOPLULUK & ERKEN ERİŞİM", href: "/hakkimizda/topluluk-erken-erisim" },
  { label: "BASINDA BİZ / GÜNCELLEMELER", href: "/hakkimizda/basinda-biz-guncellemeler" },
  { label: "CORETEAM", href: "/ekip" },
  { label: "İLETİŞİM", href: "/iletisim" },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aboutMenuOpen, setAboutMenuOpen] = useState(false);
  const aboutCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearAboutCloseTimer = () => {
    if (aboutCloseTimerRef.current) {
      clearTimeout(aboutCloseTimerRef.current);
      aboutCloseTimerRef.current = null;
    }
  };

  const openAboutMenu = () => {
    clearAboutCloseTimer();
    setAboutMenuOpen(true);
  };

  const scheduleAboutMenuClose = () => {
    clearAboutCloseTimer();
    aboutCloseTimerRef.current = setTimeout(() => {
      setAboutMenuOpen(false);
    }, 180);
  };

  useEffect(() => {
    return () => clearAboutCloseTimer();
  }, []);

  return (
    <nav className="landing-nav fixed top-0 z-50 w-full overflow-x-clip border-b border-white/10 bg-[#030915]/78 shadow-[0_10px_28px_rgba(2,8,23,0.5)] backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between px-6 py-4">
        <div className="hidden items-center gap-2 md:flex">
          {PRIMARY_TASK_ITEMS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="landing-nav-link rounded-lg border border-transparent bg-transparent px-3 py-2 font-display text-[12px] text-slate-100/90 transition-colors duration-300 hover:border-white/15 hover:bg-white/5 hover:text-[#dff4ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030915]"
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="hidden items-center gap-4 md:flex">
          {SECONDARY_NAV_ITEMS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="landing-nav-link rounded-md px-1 py-1 font-display text-slate-300 transition-colors duration-300 hover:text-[#8ddfff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030915]"
            >
              {item.finLab ? (
                <span className="inline-flex items-center">
                  <span>FIN</span>
                  <span className="landing-finlab-tag">LAB</span>
                </span>
              ) : (
                item.label
              )}
            </Link>
          ))}

          <div className="relative" onMouseEnter={openAboutMenu} onMouseLeave={scheduleAboutMenuClose}>
            <Link
              href="/#hakkimizda"
              className="landing-nav-link inline-flex items-center gap-1 rounded-md px-1 py-1 font-display text-slate-300 transition-colors duration-300 hover:text-[#8ddfff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030915]"
            >
              Hakkımızda
              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.6} />
            </Link>
            <div
              className={`absolute right-0 top-full z-50 mt-2 w-max min-w-[280px] max-w-[calc(100vw-2rem)] md:min-w-[420px] rounded-xl border border-white/20 bg-[#020a1f]/95 p-2 shadow-[0_20px_35px_rgba(0,0,0,0.38)] backdrop-blur-xl transition-all duration-200 ${
                aboutMenuOpen ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0"
              }`}
              onMouseEnter={openAboutMenu}
              onMouseLeave={scheduleAboutMenuClose}
            >
              {ABOUT_MENU_ITEMS.map((aboutItem) => (
                <Link
                  key={aboutItem.label}
                  href={aboutItem.href}
                  className="block whitespace-nowrap rounded-md px-3 py-2 font-display text-[18px] leading-[1.1] tracking-[0.01em] text-slate-100 transition-colors hover:bg-white/5 hover:text-[#8ddfff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#020a1f]"
                  onClick={() => setAboutMenuOpen(false)}
                >
                  {aboutItem.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <OnlineUsersBadge />
          <a
            href="https://itucekirdek.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="landing-itu-link hidden items-center justify-center rounded-lg border border-white/25 bg-white px-2 py-1 backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#22b7ff]/60 md:inline-flex"
            aria-label="İTÜ Çekirdek sitesine git"
          >
            <Image
              src="/partners/itucekirdek-wordmark.png"
              alt="İTÜ Çekirdek"
              width={92}
              height={29}
              className="h-5 w-auto object-contain"
            />
          </a>
          <Link
            href="/tools?mode=compare"
            className="landing-secondary-btn hidden items-center rounded-xl border border-white/12 bg-slate-900/55 px-4 py-2.5 font-display text-sm font-semibold text-slate-100 backdrop-blur-xl transition-all hover:-translate-y-0.5 hover:border-[#22b7ff]/60 hover:text-[#8ddfff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030915] sm:inline-flex"
          >
            Karşılaştırmaya Başla
          </Link>
          <button
            className="ml-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ddfff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#030915] md:hidden"
            onClick={() => setMobileOpen((current) => !current)}
            aria-label="Menüyü aç"
          >
            {mobileOpen ? <X className="h-5 w-5" strokeWidth={1.5} /> : <Menu className="h-5 w-5" strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="landing-mobile-nav space-y-4 border-t border-white/15 bg-[#030915]/92 px-6 py-6 backdrop-blur-xl md:hidden">
          <div className="space-y-2">
            <p className="font-display text-[11px] tracking-[0.08em] text-slate-400">Ana Görevler</p>
            {PRIMARY_TASK_ITEMS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="block rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-display text-slate-100 hover:border-[#22b7ff]/45 hover:text-[#8ddfff]"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="border-t border-white/15 pt-3">
            <p className="mb-1 font-display text-[11px] tracking-[0.08em] text-slate-400">Kurumsal</p>
            {SECONDARY_NAV_ITEMS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="block py-1.5 font-display text-slate-300 hover:text-[#8ddfff]"
                onClick={() => setMobileOpen(false)}
              >
                {item.finLab ? (
                  <span className="inline-flex items-center">
                    <span>FIN</span>
                    <span className="landing-finlab-tag">LAB</span>
                  </span>
                ) : (
                  item.label
                )}
              </Link>
            ))}

            <div className="mt-2 border-t border-white/10 pt-2">
              <p className="mb-1 font-display text-[11px] tracking-[0.08em] text-slate-400">Hakkımızda</p>
              {ABOUT_MENU_ITEMS.map((aboutItem) => (
                <Link
                  key={aboutItem.label}
                  href={aboutItem.href}
                  className="block py-1.5 font-display text-slate-300 hover:text-[#8ddfff]"
                  onClick={() => setMobileOpen(false)}
                >
                  {aboutItem.label}
                </Link>
              ))}
            </div>
          </div>

          <Link
            href="/tools?mode=compare"
            className="block border-t border-white/15 pt-2 font-display font-semibold text-[#8ddfff]"
            onClick={() => setMobileOpen(false)}
          >
            Karşılaştırmaya Başla
          </Link>
        </div>
      )}
    </nav>
  );
}
