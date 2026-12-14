import { useEffect } from "react";
import { useMotionValue, useTransform, motion } from "framer-motion";
import FacetGlassShards3D from "./FacetGlassShards3D";
import VelarisHeroBackground from "@/components/velaris-hero/VelarisHeroBackground";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/* ============================================================================
 * COLOURS — every hex value the hero backdrop uses. Locked palette only:
 * red 50–900 / Orange 50–900 / black + near-black.
 * ========================================================================== */
const HERO_COLORS = {
  /** Animated simplex field behind the glass: deep red → orange. */
  shader: ["#a80a19", "#EB7009", "#e86021", "#A5071C"] as string[],
  /** Fallback backdrop while the shader warms up. */
  base: "#770712",
  black: "#000000",
} as const;

/** Dark falloff gradient used at the bottom edge of the hero. */
const BOTTOM_FADE = `linear-gradient(to bottom, transparent 10%, ${HERO_COLORS.black} 95%)`;

/** Soft black vignette that keeps the hero copy readable over the glass. */
const COPY_VIGNETTE =
  "radial-gradient(ellipse 62% 58% at 50% 58%, rgba(0, 0, 0, 0.38) 0%, rgba(0, 0, 0, 0.16) 55%, rgba(0, 0, 0, 0) 78%)";

export default function HeroVoronoiBackground() {
  const scrollProgress = useMotionValue(0);

  useEffect(() => {
    const hero = document.querySelector("#hero");
    if (!hero) return;

    const trigger = ScrollTrigger.create({
      trigger: hero,
      start: "top top",
      end: "bottom top",
      onUpdate: (self) => {
        scrollProgress.set(self.progress);
      },
    });

    return () => trigger.kill();
  }, [scrollProgress]);

  const overlayOpacity = useTransform(scrollProgress, [0.35, 1], [0, 1]);

  return (
    <div className="relative bg-black w-full h-full min-h-[100dvh]">
      <VelarisHeroBackground
        colors={HERO_COLORS.shader}
        className="absolute inset-0 h-full min-h-[100dvh] w-full"
      />

      <FacetGlassShards3D scrollProgress={scrollProgress} />

      {/* Soft black vignette behind the copy so the glass panes stay readable. */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: COPY_VIGNETTE }}
      />

      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundColor: HERO_COLORS.black, opacity: overlayOpacity }}
      />

      <div
        className="absolute left-0 bottom-0 w-full h-48 pointer-events-none"
        style={{ background: BOTTOM_FADE }}
      />
    </div>
  );
}
