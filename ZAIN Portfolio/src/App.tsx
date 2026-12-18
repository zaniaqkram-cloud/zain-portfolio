import { lazy, Suspense, useEffect, useRef, useState } from "react";
import LoadingScreen from "./components/LoadingScreen";
import Navbar from "./components/Navbar";

const Hero = lazy(() => import("./components/Hero"));
const About = lazy(() => import("./components/About"));
const Services = lazy(() => import("./components/Services"));
const Process = lazy(() => import("./components/Process"));
const Explorations = lazy(() => import("./components/Explorations"));
const Contact = lazy(() => import("./components/Contact"));
const ResumePage = lazy(() => import("./pages/ResumePage"));

type AppView = "portfolio" | "resume";
type PendingNavigation =
  | { type: "section"; id: string }
  | { type: "restore"; y: number };

function getViewFromPath(pathname: string): AppView {
  return pathname.replace(/\/+$/, "") === "/resume" ? "resume" : "portfolio";
}

function SectionFallback() {
  return <div className="h-96 bg-black" />;
}

export default function App() {
  const [isLoading, setIsLoading] = useState(
    () => getViewFromPath(window.location.pathname) !== "resume"
  );
  const [view, setView] = useState<AppView>(() =>
    getViewFromPath(window.location.pathname)
  );
  const [navTick, setNavTick] = useState(0);
  const portfolioScrollRef = useRef(0);
  const pendingNavRef = useRef<PendingNavigation | null>(null);

  // Keep the view in sync with browser back/forward navigation.
  useEffect(() => {
    const handlePopState = () => {
      setView(getViewFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.title =
      view === "resume" ? "Resume — Zain Akram" : "Zain Akram — Creative Designer";
  }, [view]);

  useEffect(() => {
    if (view === "resume") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [view]);

  // Portfolio sections are lazy; wait until the requested anchor exists.
  useEffect(() => {
    if (view !== "portfolio") return;
    const target = pendingNavRef.current;
    if (!target) return;

    let frame = 0;
    let attempts = 0;
    let cancelled = false;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const resolve = () => {
      if (cancelled) return;

      if (target.type === "restore") {
        // Wait for lazy sections to rebuild enough height before restoring.
        if (
          document.documentElement.scrollHeight >=
            target.y + window.innerHeight ||
          attempts > 120
        ) {
          pendingNavRef.current = null;
          window.scrollTo({ top: target.y, behavior: "instant" });
          return;
        }
        attempts += 1;
        frame = window.requestAnimationFrame(resolve);
        return;
      }

      const el = document.getElementById(target.id);
      if (el) {
        pendingNavRef.current = null;
        if (target.id === "hero") {
          window.scrollTo({
            top: 0,
            behavior: reduceMotion ? "instant" : "smooth",
          });
        } else {
          el.scrollIntoView({
            behavior: reduceMotion ? "instant" : "smooth",
          });
        }
        return;
      }

      attempts += 1;
      if (attempts > 120) {
        pendingNavRef.current = null;
        return;
      }
      frame = window.requestAnimationFrame(resolve);
    };

    frame = window.requestAnimationFrame(resolve);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [view, navTick]);

  const handleOpenResume = () => {
    if (view === "resume") return;
    portfolioScrollRef.current = window.scrollY;
    window.history.pushState({ view: "resume" }, "", "/resume");
    setView("resume");
  };

  const handleBackToPortfolio = () => {
    if (view !== "resume") return;
    window.history.pushState({ view: "portfolio" }, "", "/");
    pendingNavRef.current = { type: "restore", y: portfolioScrollRef.current };
    setView("portfolio");
    setNavTick((tick) => tick + 1);
  };

  const handleNavigatePortfolio = (sectionId: string) => {
    if (view !== "resume") {
      const el = document.getElementById(sectionId);
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (sectionId === "hero") {
        window.scrollTo({
          top: 0,
          behavior: reduceMotion ? "instant" : "smooth",
        });
      } else {
        el?.scrollIntoView({
          behavior: reduceMotion ? "instant" : "smooth",
        });
      }
      return;
    }

    window.history.pushState({ view: "portfolio" }, "", "/");
    pendingNavRef.current = { type: "section", id: sectionId };
    setView("portfolio");
    setNavTick((tick) => tick + 1);
  };

  return (
    <>
      {isLoading && (
        <LoadingScreen onComplete={() => setIsLoading(false)} />
      )}
      {!isLoading && (
        <div className="app-shell bg-black min-h-screen w-full overflow-x-hidden selection:bg-red-500/30">
          <Navbar
            currentView={view}
            onNavigateResume={handleOpenResume}
            onNavigatePortfolio={handleNavigatePortfolio}
          />
          {view === "resume" ? (
            <Suspense fallback={<SectionFallback />}>
              <ResumePage onBack={handleBackToPortfolio} />
            </Suspense>
          ) : (
            <>
              <Suspense fallback={<SectionFallback />}>
                <Hero />
              </Suspense>
              <Suspense fallback={<SectionFallback />}>
                <About />
              </Suspense>
              <Suspense fallback={<SectionFallback />}>
                <Services />
              </Suspense>
              <Suspense fallback={<SectionFallback />}>
                <Process />
              </Suspense>
              <Suspense fallback={<SectionFallback />}>
                <Explorations />
              </Suspense>
              <Suspense fallback={<SectionFallback />}>
                <Contact />
              </Suspense>
            </>
          )}
        </div>
      )}
    </>
  );
}
