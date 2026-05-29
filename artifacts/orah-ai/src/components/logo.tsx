import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [beat, setBeat] = useState(0);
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
    const pattern = [0, 1, 0, 1, 0, 0, 0, 0];
    let step = 0;
    const id = setInterval(() => {
      step = (step + 1) % pattern.length;
      setBeat(pattern[step]);
    }, 160);
    return () => clearInterval(id);
  }, []);

  const active = beat === 1;

  // colours switch to red when offline
  const dotColorActive  = online ? "#4ade80" : "#f87171";
  const dotColorIdle    = online ? "#22c55e" : "#dc2626";
  const midRingColor    = online ? "#166534" : "#7f1d1d";
  const glowColorHex    = online ? "34,197,94"  : "239,68,68";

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
  const rDot = active ? 13 : 9;
  const dotColor = active ? dotColorActive : dotColorIdle;
  const glowRadius = active ? 20 : 10;
  const glowOpacity = active ? 0.7 : 0.25;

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
            <stop offset="0%" stopColor={dotColorActive} stopOpacity={glowOpacity} />
            <stop offset="100%" stopColor={dotColorActive} stopOpacity="0" />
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

        {/* Centre heartbeat dot */}
        <circle
          cx={cx}
          cy={cy}
          r={rDot}
          fill={dotColor}
          style={{ transition: "r 0.07s ease, fill 0.07s ease" }}
        />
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
