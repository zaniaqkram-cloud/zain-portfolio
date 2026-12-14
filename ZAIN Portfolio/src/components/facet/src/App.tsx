import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InfoModal, type ModalSection } from './components/InfoModal';
import { StaticFallbackHero } from './components/StaticFallbackHero';
import {
  computeNavTextMetrics,
  computePanelTextMetrics,
  GLASS_DEFINITIONS,
  PANEL_COPY,
} from './facetContent';
import { FacetSceneController, type ScenePhase } from './facetScene';
import { computeLayout } from './glassMath';

function checkWebGLAndMotion(): { useFallback: boolean } {
  if (typeof window === 'undefined') return { useFallback: true };
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return { useFallback: true };

  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { useFallback: true };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { useFallback: false };
  } catch {
    return { useFallback: true };
  }
}

export default function App() {
  const { useFallback } = useMemo(() => checkWebGLAndMotion(), []);
  const [modalSection, setModalSection] = useState<ModalSection>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const navOverlayRef = useRef<HTMLElement | null>(null);
  const panelOverlayRef = useRef<HTMLDivElement | null>(null);
  const definitionsRef = useRef<HTMLElement | null>(null);
  const backButtonRef = useRef<HTMLButtonElement | null>(null);
  const sceneRef = useRef<FacetSceneController | null>(null);

  const [phase, setPhase] = useState<ScenePhase>('entering');
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 960,
  }));

  const layout = useMemo(() => computeLayout(viewport.w, viewport.h), [viewport.w, viewport.h]);
  const panelMetrics = useMemo(() => computePanelTextMetrics(layout), [layout]);
  const navMetrics = useMemo(() => computeNavTextMetrics(layout), [layout]);

  const handleBack = useCallback(() => {
    sceneRef.current?.reassembleToHero();
  }, []);

  const handleReadPaper = useCallback(() => {
    sceneRef.current?.shatterToDefinitions();
  }, []);

  useEffect(() => {
    document.body.dataset.state = useFallback ? 'static' : phase;
  }, [phase, useFallback]);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (useFallback || !canvasMountRef.current) return;

    const autostart =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1';

    const controller = new FacetSceneController(
      canvasMountRef.current,
      {
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
        },
        onDefinitionsOpacity: (opacity) => {
          if (definitionsRef.current) {
            definitionsRef.current.style.opacity = String(opacity);
          }
        },
        onBackSliverScreenBounds: (bounds) => {
          const btn = backButtonRef.current;
          if (!btn) return;
          if (!bounds.visible) {
            btn.style.opacity = '0';
            btn.style.pointerEvents = 'none';
          } else {
            btn.style.left = `${bounds.cx - bounds.w * 0.5}px`;
            btn.style.top = `${bounds.cy - bounds.h * 0.5}px`;
            btn.style.width = `${bounds.w}px`;
            btn.style.height = `${bounds.h}px`;
            btn.style.pointerEvents = 'auto';
          }
        },
        onBackClick: () => {
          controller.reassembleToHero();
        },
      },
      autostart
    );

    sceneRef.current = controller;
    controller.setOverlayElements(navOverlayRef.current, panelOverlayRef.current);

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, [useFallback]);

  if (useFallback) {
    return (
      <>
        <StaticFallbackHero onOpenSection={setModalSection} />
        <InfoModal section={modalSection} onClose={() => setModalSection(null)} />
      </>
    );
  }

  const heroInteractive = phase === 'idle' || phase === 'entering' || phase === 'reassembling';
  const showDefinitions = phase === 'shattering' || phase === 'definitions' || phase === 'reassembling';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050507]">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        data-testid="facet-webgl-canvas"
        className="fixed inset-0 z-0"
      />

      {/* Transparent Homography-Mapped Nav Overlay */}
      <header
        ref={navOverlayRef}
        aria-hidden={!heroInteractive}
        className="glass-text-layer fixed left-0 top-0 z-10 origin-top-left"
        style={{
          pointerEvents: heroInteractive ? 'auto' : 'none',
          visibility: phase === 'definitions' ? 'hidden' : 'visible',
        }}
      >
        <div
          className="absolute flex items-center"
          style={{
            left: `${navMetrics.padX}px`,
            top: '50%',
            transform: 'translateY(-50%)',
            gap: `${layout.isPhone ? 8 : Math.max(8, 12 * layout.scaleS)}px`,
          }}
        >
          <span
            style={{
              width: `${navMetrics.markSize}px`,
              height: `${navMetrics.markSize}px`,
              display: 'inline-block',
            }}
            aria-hidden="true"
          />
          <span
            style={{
              fontSize: `${navMetrics.brandSize}px`,
              fontWeight: 550,
              whiteSpace: 'nowrap',
            }}
          >
            Facet
          </span>
        </div>

        {!navMetrics.compact && (
          <nav
            aria-label="Primary navigation"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center"
            style={{ gap: `${navMetrics.centerGap}px`, fontSize: `${navMetrics.linkSize}px` }}
          >
            <button
              type="button"
              tabIndex={heroInteractive ? 0 : -1}
              onClick={() => setModalSection('studio')}
              onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('nav-studio')}
              onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
              onFocus={() => sceneRef.current?.setHoveredDomTarget('nav-studio')}
              onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
              className="cursor-pointer whitespace-nowrap px-1 py-1.5"
            >
              Studio
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              tabIndex={heroInteractive ? 0 : -1}
              onClick={() => setModalSection('materials')}
              onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('nav-materials')}
              onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
              onFocus={() => sceneRef.current?.setHoveredDomTarget('nav-materials')}
              onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
              className="cursor-pointer whitespace-nowrap px-1 py-1.5"
            >
              Materials
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              tabIndex={heroInteractive ? 0 : -1}
              onClick={() => setModalSection('pricing')}
              onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('nav-pricing')}
              onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
              onFocus={() => sceneRef.current?.setHoveredDomTarget('nav-pricing')}
              onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
              className="cursor-pointer whitespace-nowrap px-1 py-1.5"
            >
              Pricing
            </button>
          </nav>
        )}

        <button
          type="button"
          tabIndex={heroInteractive ? 0 : -1}
          onClick={() => setModalSection('signin')}
          onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('nav-signin')}
          onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
          onFocus={() => sceneRef.current?.setHoveredDomTarget('nav-signin')}
          onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
          className="absolute top-1/2 -translate-y-1/2 cursor-pointer whitespace-nowrap px-1 py-1.5"
          style={{
            right: `${navMetrics.padX}px`,
            fontSize: `${navMetrics.linkSize}px`,
            fontWeight: 450,
          }}
        >
          Sign in
        </button>
      </header>

      {/* Transparent Homography-Mapped Panel Overlay (Selectable Text + Real Hit Areas) */}
      <main
        ref={panelOverlayRef}
        aria-hidden={!heroInteractive}
        className="glass-text-layer fixed left-0 top-0 z-10 origin-top-left"
        style={{
          pointerEvents: heroInteractive ? 'auto' : 'none',
          visibility: phase === 'definitions' ? 'hidden' : 'visible',
        }}
      >
        <p
          className="absolute m-0 whitespace-nowrap"
          style={{
            left: `${panelMetrics.padX}px`,
            top: `${panelMetrics.eyebrowY - panelMetrics.eyebrowSize * 0.92}px`,
            fontSize: `${panelMetrics.eyebrowSize}px`,
            letterSpacing: `${panelMetrics.eyebrowTracking}px`,
            fontWeight: 500,
            lineHeight: 1,
          }}
        >
          {PANEL_COPY.eyebrow}
        </p>

        <h1
          className="absolute m-0"
          style={{
            left: `${panelMetrics.headlineX}px`,
            top: `${panelMetrics.headlineY}px`,
            fontSize: `${panelMetrics.headlineSize}px`,
            lineHeight: `${panelMetrics.headlineLineHeight}px`,
            letterSpacing: '-0.045em',
            fontWeight: 500,
          }}
        >
          {PANEL_COPY.headlineLines[0]}
          <br />
          {PANEL_COPY.headlineLines[1]}
        </h1>

        <p
          className="absolute m-0"
          style={{
            left: `${panelMetrics.subX}px`,
            top: `${panelMetrics.subY}px`,
            fontSize: `${panelMetrics.subSize}px`,
            lineHeight: `${panelMetrics.subLineHeight}px`,
            fontWeight: 400,
            maxWidth: layout.isPhone ? `${layout.panelWidth - panelMetrics.padX * 2}px` : 'none',
          }}
        >
          {layout.isPhone ? (
            PANEL_COPY.subTextFull
          ) : (
            <>
              {PANEL_COPY.subLinesDesktop[0]}
              <br />
              {PANEL_COPY.subLinesDesktop[1]}
            </>
          )}
        </p>

        <button
          type="button"
          tabIndex={heroInteractive ? 0 : -1}
          onClick={() => setModalSection('studio')}
          onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('open-studio')}
          onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
          onFocus={() => sceneRef.current?.setHoveredDomTarget('open-studio')}
          onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
          className="absolute cursor-pointer flex items-center justify-center whitespace-nowrap"
          style={{
            left: `${panelMetrics.pillX}px`,
            top: `${panelMetrics.ctaY}px`,
            width: `${panelMetrics.pillW}px`,
            height: `${panelMetrics.pillH}px`,
            borderRadius: `${panelMetrics.pillRadius}px`,
            fontSize: `${panelMetrics.pillFontSize}px`,
            fontWeight: 500,
          }}
        >
          {PANEL_COPY.ctaPrimary}
        </button>

        <button
          type="button"
          tabIndex={heroInteractive ? 0 : -1}
          onClick={handleReadPaper}
          onMouseEnter={() => sceneRef.current?.setHoveredDomTarget('read-paper')}
          onMouseLeave={() => sceneRef.current?.setHoveredDomTarget(null)}
          onFocus={() => sceneRef.current?.setHoveredDomTarget('read-paper')}
          onBlur={() => sceneRef.current?.setHoveredDomTarget(null)}
          className="absolute cursor-pointer inline-flex items-center whitespace-nowrap"
          style={{
            left: `${panelMetrics.paperX}px`,
            top: `${panelMetrics.ctaY}px`,
            height: `${panelMetrics.pillH}px`,
            fontSize: `${panelMetrics.paperFontSize}px`,
            fontWeight: 500,
          }}
        >
          {PANEL_COPY.ctaSecondary}
        </button>

        <span
          className="absolute whitespace-nowrap"
          style={{
            left: `${panelMetrics.padX}px`,
            top: `${panelMetrics.footerY - panelMetrics.footerSize * 0.9}px`,
            fontSize: `${panelMetrics.footerSize}px`,
            lineHeight: 1,
          }}
        >
          {PANEL_COPY.footerLeft}
        </span>

        <span
          className="absolute whitespace-nowrap"
          style={{
            right: `${panelMetrics.padX}px`,
            top: `${panelMetrics.footerY - panelMetrics.footerSize * 0.9}px`,
            fontSize: `${panelMetrics.footerSize}px`,
            lineHeight: 1,
          }}
        >
          {PANEL_COPY.footerRight}
        </span>
      </main>

      {/* Definitions View (fades in from 0.28 s over 0.4 s) */}
      <section
        ref={definitionsRef}
        aria-hidden={!showDefinitions}
        className="definitions-column z-20"
        style={{
          opacity: 0,
          pointerEvents: phase === 'definitions' ? 'auto' : 'none',
          visibility: showDefinitions ? 'visible' : 'hidden',
        }}
      >
        <h2 className="definitions-title">Real-time glass, in five terms.</h2>
        <div className="definitions-list">
          {GLASS_DEFINITIONS.map((item) => (
            <p key={item.term} className="definitions-item">
              <strong>{item.term}</strong> — {item.body}
            </p>
          ))}
        </div>
      </section>

      {/* Accessible hit area over the 3D "← Back" glass sliver */}
      <button
        ref={backButtonRef}
        type="button"
        tabIndex={phase === 'definitions' ? 0 : -1}
        aria-hidden={phase !== 'definitions'}
        onClick={handleBack}
        className="fixed z-30 cursor-pointer bg-transparent text-transparent select-none focus-visible:outline-2 focus-visible:outline-[#b9abff] rounded"
        style={{
          opacity: 0,
          pointerEvents: 'none',
        }}
      >
        ← Back
      </button>

      <InfoModal section={modalSection} onClose={() => setModalSection(null)} />
    </div>
  );
}
