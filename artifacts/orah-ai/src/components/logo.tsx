import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [pulse, setPulse] = useState(0); // 0..1 smooth sine value
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    let raf: number;
    const period = 1600; // ms per full pulse cycle
    const start = performance.now();
    const tick = (now: number) => {
      const t = ((now - start) % period) / period; // 0..1
      // sine wave: 0 → 1 → 0 smoothly
      const v = (Math.sin(t * Math.PI * 2 - Math.PI / 2) + 1) / 2;
      setPulse(v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // colours: green online, red offline
  const colorBright = online ? "#4ade80" : "#f87171";
  const colorDim    = online ? "#14532d" : "#450a0a";
  const midRingColor = online ? "#166534" : "#7f1d1d";

  const sizes = {
    sm: { px: 30, text: "text-base" },
    md: { px: 42, text: "text-2xl" },
    lg: { px: 60, text: "text-4xl" },
  }[size];

  const gap = { sm: "gap-1.5", md: "gap-2", lg: "gap-3" }[size];

  // SVG coordinate space: 100×100 viewBox
  const cx = 50;
  const cy = 50;
  const rOuter = 46;
  const rRingInner = 37;
  const rMidOuter = 30;
  const rMidInner = 22;

  // Smooth pulse-driven values
  const rDot = 8 + pulse * 6;            // 8 → 14
  const glowRadius = 8 + pulse * 16;     // 8 → 24
  const glowOpacity = 0.15 + pulse * 0.6; // 0.15 → 0.75
  const dotColor = colorBright;          // always bright, glow handles depth

  return (
    <div className={`flex items-center ${gap} select-none`}>
      {/* SVG O logo */}
      <svg
        width={sizes.px}
        height={sizes.px}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Glow filter */}
        <defs>
          <radialGradient id="dotGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={colorBright} stopOpacity={glowOpacity} />
            <stop offset="100%" stopColor={colorBright} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Black background fill */}
        <circle cx={cx} cy={cy} r={rOuter} fill="#000" />

        {/* White outer ring */}
        <circle cx={cx} cy={cy} r={(rOuter + rRingInner) / 2}
          stroke="#ffffff"
          strokeWidth={rOuter - rRingInner}
          fill="none"
        />

        {/* Mid ring — dark-green online, dark-red offline */}
        <circle cx={cx} cy={cy} r={(rMidOuter + rMidInner) / 2}
          stroke={midRingColor}
          strokeWidth={rMidOuter - rMidInner}
          fill="none"
        />

        {/* Glow halo behind dot */}
        <circle
          cx={cx} cy={cy} r={glowRadius}
          fill="url(#dotGlow)"
          style={{ transition: "r 0.07s ease" }}
        />

        {/* Centre pulse dot */}
        <circle cx={cx} cy={cy} r={rDot} fill={dotColor} />
      </svg>

      {/* rahAI text */}
      {showText && (
        <span
          className={`font-bold leading-none text-foreground ${sizes.text}`}
          style={{ letterSpacing: "-0.03em" }}
        >
          rah<span style={{ color: "#4ade80" }}>AI</span>
        </span>
      )}
    </div>
  );
}
