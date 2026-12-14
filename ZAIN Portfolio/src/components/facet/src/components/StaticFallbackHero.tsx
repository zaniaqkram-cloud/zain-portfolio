import { useState } from 'react';
import { GLASS_DEFINITIONS, PANEL_COPY } from '../facetContent';

interface StaticFallbackHeroProps {
  onOpenSection: (section: 'studio' | 'materials' | 'pricing' | 'signin') => void;
}

export function StaticFallbackHero({ onOpenSection }: StaticFallbackHeroProps) {
  const [view, setView] = useState<'hero' | 'definitions'>('hero');

  if (view === 'definitions') {
    return (
      <main
        className="relative w-full h-full bg-[#050507] text-white overflow-y-auto"
        data-state="definitions"
      >
        <button
          type="button"
          onClick={() => setView('hero')}
          className="fixed left-[16%] top-[21%] px-5 py-2.5 text-sm font-medium text-white hover:text-[#b9abff] bg-[#17171b] border border-white/15 rounded-md cursor-pointer transition-colors"
        >
          ← Back
        </button>

        <section className="definitions-column">
          <h1 className="definitions-title">Real-time glass, in five terms.</h1>
          <div className="definitions-list">
            {GLASS_DEFINITIONS.map((item) => (
              <p key={item.term} className="definitions-item">
                <strong>{item.term}</strong> — {item.body}
              </p>
            ))}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main
      className="w-full h-full bg-[#050507] flex items-center justify-center p-4 sm:px-[5.5vw] sm:py-[8.5vh]"
      data-state="idle"
    >
      <div className="w-full h-full flex flex-col gap-[14px]">
        <header className="h-[10.8%] min-h-[54px] rounded-[16px] bg-[#17171b] border border-white/12 px-6 sm:px-9 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              className="w-4 h-4 rounded-[4px] bg-white/15 border border-white/35 inline-block"
              aria-hidden="true"
            />
            <span className="font-medium text-white text-[15px]">Facet</span>
          </div>

          <nav className="hidden sm:flex items-center gap-4 text-[13px] text-white/60">
            <button
              type="button"
              onClick={() => onOpenSection('studio')}
              className="hover:text-white cursor-pointer"
            >
              Studio
            </button>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <button
              type="button"
              onClick={() => onOpenSection('materials')}
              className="hover:text-white cursor-pointer"
            >
              Materials
            </button>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <button
              type="button"
              onClick={() => onOpenSection('pricing')}
              className="hover:text-white cursor-pointer"
            >
              Pricing
            </button>
          </nav>

          <button
            type="button"
            onClick={() => onOpenSection('signin')}
            className="text-[13px] text-white/70 hover:text-white cursor-pointer"
          >
            Sign in
          </button>
        </header>

        <section className="flex-1 rounded-[16px] bg-[#17171b] border border-white/12 px-6 sm:px-14 py-8 sm:py-10 flex flex-col justify-between">
          <p className="text-[11px] tracking-[0.2em] text-white/40 font-medium">
            {PANEL_COPY.eyebrow}
          </p>

          <div className="my-auto py-4">
            <h1 className="text-[44px] sm:text-[84px] font-medium tracking-[-0.045em] leading-[0.97] bg-gradient-to-b from-[#dcdce0] to-[#bdbdc3] bg-clip-text text-transparent">
              {PANEL_COPY.headlineLines[0]}
              <br />
              {PANEL_COPY.headlineLines[1]}
            </h1>

            <p className="mt-6 text-[14px] sm:text-[16px] leading-[1.5] text-white/55 max-w-[540px]">
              {PANEL_COPY.subTextFull}
            </p>

            <div className="mt-7 flex items-center gap-6">
              <button
                type="button"
                onClick={() => onOpenSection('studio')}
                className="px-5 py-2.5 rounded-[6px] bg-[#ececf0] hover:bg-[#36d67e] text-[#070709] text-[13px] font-medium cursor-pointer transition-colors"
              >
                {PANEL_COPY.ctaPrimary}
              </button>
              <button
                type="button"
                onClick={() => setView('definitions')}
                className="text-[13px] font-medium text-white/85 hover:text-white hover:underline cursor-pointer"
              >
                {PANEL_COPY.ctaSecondary}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-white/35">
            <span>{PANEL_COPY.footerLeft}</span>
            <span>{PANEL_COPY.footerRight}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
