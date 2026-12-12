import { useEffect } from "react";
import { useMotionValue, useTransform, motion } from "framer-motion";
import FacetGlassShards from "./FacetGlassShards";
import VelarisHeroBackground from "@/components/velaris-hero/VelarisHeroBackground";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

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
        colors={["#a80a19", "#EB7009", "#e86021", "#A5071C"]}
        className="absolute inset-0 h-full min-h-[100dvh] w-full"
      />

      <FacetGlassShards scrollProgress={scrollProgress} />

      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundColor: "#000", opacity: overlayOpacity }}
      />

      <div
        className="absolute left-0 bottom-0 w-full h-48 pointer-events-none"
        style={{
          background:
            "linear-gradient(to bottom, transparent 10%, #000000 95%)",
        }}
      />
    </div>
  );
}
