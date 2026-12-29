import { useEffect, useRef } from "react";
import { ArrowUpRight, MapPin, AlertCircle, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import KeycapButton from "@/components/ui/keycap-button";

function rand(i: number) {
  const x = Math.sin(i * 47.853 + 3.1) * 43758.5453;
  return x - Math.floor(x);
}

export interface HeroStat {
  label: string;
  value: string;
}

/** CivicPulse hero: transparent over global flow shader, with subtle particle drift. */
export function SnowfallCabinHero({
  word = "Your",
  script = "Community",
  tagline = "Report civic issues, track progress, and strengthen local accountability.",
  stats = [
    { label: "Reports", value: "Live" },
    { label: "Map", value: "Public" },
    { label: "Status", value: "Tracked" },
  ],
  onPrimary,
  onSecondary,
  right,
  className,
}: {
  /** Big sans word. */
  word?: string;
  /** Italic serif word that overlaps it. */
  script?: string;
  tagline?: string;
  stats?: HeroStat[];
  onPrimary?: () => void;
  onSecondary?: () => void;
  right?: ReactNode;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const box = host.current;
    if (!el || !box || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let wind = 0;
    let windGoal = 0;
    const flakes = Array.from({ length: 180 }, (_, i) => ({
      x: rand(i + 10),
      y: rand(i + 400),
      z: 0.3 + rand(i + 800) * 0.7,
      p: rand(i + 1200) * Math.PI * 2,
    }));
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = box.clientWidth;
      h = box.clientHeight;
      el.width = w * dpr;
      el.height = h * dpr;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    const onMove = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      windGoal = ((e.clientX - r.left) / r.width - 0.5) * 2;
    };
    box.addEventListener("pointermove", onMove);
    let raf = 0;
    let t = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      t += 0.016;
      wind += (windGoal - wind) * 0.02;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += (0.0007 + f.z * 0.0012) * (1 + f.z);
        f.x += (Math.sin(t + f.p) * 0.00035 + wind * 0.0012) * f.z;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        if (f.x > 1.02) f.x = -0.02;
        if (f.x < -0.02) f.x = 1.02;
        ctx.globalAlpha = 0.10 + f.z * 0.22;
        ctx.fillStyle = "#7fa8c4";
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, 0.6 + f.z * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    frame();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      box.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <section ref={host} className={cn("relative min-h-[640px] h-[78svh] w-full overflow-hidden bg-transparent text-ink-950", className)}>
      {/* Animated flow shader comes from global Layout background */}
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-[1] size-full" />

      <div className="relative z-10 mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center w-full">
          <div>
            <p className="mb-4 text-xs font-semibold tracking-[0.28em] text-ink-600 uppercase">CivicPulse • Community Intelligence</p>
            <h1 className="max-w-4xl">
              <span className="block text-[clamp(3.4rem,10vw,7.5rem)] leading-[0.85] font-black tracking-[-0.05em] uppercase text-ink-950">{word}</span>
              <span className="-mt-[0.2em] block pl-[0.15em] font-serif text-[clamp(3rem,8.5vw,6.5rem)] leading-none text-brand-800 italic">{script}</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base sm:text-lg text-ink-700 leading-relaxed">{tagline}</p>

            <div className="mt-8 flex flex-wrap gap-3">
              <KeycapButton tone="dark" onClick={onPrimary} icon={<ArrowUpRight className="size-4" />}>
                Report an Issue
              </KeycapButton>
              <KeycapButton tone="plain" onClick={onSecondary} icon={<MapPin className="size-4" />}>
                Explore Community Map
              </KeycapButton>
            </div>

            <aside className="mt-10 w-full max-w-md rounded-3xl border border-ink-200/70 bg-[#f4f8fb]/55 p-5">
              <p className="text-xs tracking-widest text-ink-500 uppercase">Live public platform</p>
              <h2 className="mt-1 text-xl font-semibold text-ink-950">Civic issue reporting & tracking</h2>
              <ul className="mt-4 flex gap-5 text-sm text-ink-700">
                <li className="flex items-center gap-1.5"><AlertCircle className="size-4 text-brand-800" /> {stats[0]?.value} {stats[0]?.label}</li>
                <li className="flex items-center gap-1.5"><MapPin className="size-4 text-brand-800" /> {stats[1]?.value} {stats[1]?.label}</li>
                <li className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-brand-800" /> {stats[2]?.value} {stats[2]?.label}</li>
              </ul>
              <p className="mt-4 text-xs text-ink-500">Deterministic community intelligence. No AI. Built for transparent local action.</p>
            </aside>
          </div>
          {right && <div className="flex justify-center lg:justify-end">{right}</div>}
        </div>
      </div>
    </section>
  );
}

export default SnowfallCabinHero;
