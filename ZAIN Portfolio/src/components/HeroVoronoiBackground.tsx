import { useState, useEffect } from "react";
import { useMotionValue, useTransform, motion } from "framer-motion";
import { voronoiCells } from "./voronoiCells";
import VoronoiCell from "./VoronoiCell";
import VelarisHeroBackground from "@/components/velaris-hero/VelarisHeroBackground";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const ORIGINAL_W = 1920;
const ORIGINAL_H = 1080;
const CANVAS_CENTER_X = ORIGINAL_W / 2;
const CANVAS_CENTER_Y = ORIGINAL_H / 2;

export default function HeroVoronoiBackground() {
  const [vw, setVw] = useState(window.innerWidth);
  const [vh, setVh] = useState(window.innerHeight);

  const scrollProgress = useMotionValue(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const handler = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setVw(window.innerWidth);
        setVh(window.innerHeight);
      }, 80);
    };
    window.addEventListener("resize", handler);
    return () => {
      window.removeEventListener("resize", handler);
      clearTimeout(timer);
    };
  }, []);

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

  const scale = Math.max(vw / ORIGINAL_W, vh / ORIGINAL_H);
  const offsetX = (ORIGINAL_W * scale - vw) / 2;
  const offsetY = (ORIGINAL_H * scale - vh) / 2;

  return (
    <div className="relative bg-black w-full h-full min-h-[100dvh]">
      <VelarisHeroBackground
        bg="#000000"
        colors={["#a80a19", "#5c060e", "#e86021", "#47040b"]}
        className="absolute inset-0 h-full min-h-[100dvh] w-full"
      />

      <div className="absolute inset-0">
        {voronoiCells.map((cell) => (
          <VoronoiCell
            key={cell.id}
            cell={cell}
            canvasScale={scale}
            offsetX={offsetX}
            offsetY={offsetY}
            viewportW={vw}
            viewportH={vh}
            scrollProgress={scrollProgress}
            canvasCenterX={CANVAS_CENTER_X}
            canvasCenterY={CANVAS_CENTER_Y}
          />
        ))}
      </div>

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
