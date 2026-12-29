import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface LightDarkPhoneMockupProps {
  /** Screen content. */
  light: ReactNode;
  /** Kept for compatibility; ignored (white mode only). */
  dark?: ReactNode;
  defaultSplit?: number;
  slant?: number;
  device?: "iphone";
  className?: string;
}

/** iPhone mockup showing the app screen (white mode). */
export default function LightDarkPhoneMockup({ light, className }: LightDarkPhoneMockupProps) {
  return (
    <div className={cn("w-full max-w-[19rem]", className)}>
      <div className="rounded-[3.1rem] bg-[linear-gradient(135deg,#5d6066,#17181a_30%,#2a2c30_70%,#6b6e74)] p-[3px] shadow-[0_40px_60px_-24px_rgb(0_0_0/0.45)]">
        <div className="rounded-[2.95rem] bg-black p-2.5">
          <div className="relative aspect-[9/19.5] overflow-hidden rounded-[2.35rem] bg-white">
            <div className="absolute inset-0">{light}</div>
            <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-6 w-20 -translate-x-1/2 rounded-full bg-black" />
          </div>
        </div>
      </div>
    </div>
  );
}
