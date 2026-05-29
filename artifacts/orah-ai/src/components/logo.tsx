import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [beat, setBeat] = useState(0);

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

  const sizes = {
    sm: { px: 30, text: "text-base" },
    md: { px: 42, text: "text-2xl" },
    lg: { px: 60, text: "text-4xl" },
  }[size];

  const gap = { sm: "gap-1.5", md: "gap-2", lg: "gap-3" }[size];

  // SVG coordinate space: 100×100 viewBox
  const cx = 50;
  const cy = 50;
  const rOuter = 46;      // white ring outer edge
  const rRingInner = 37;  // white ring inner edge (thickness ~9)
  const rMidOuter = 30;   // dark-green ring outer edge
  const rMidInner = 22;   // dark-green ring inner edge
  const rDot = active ? 13 : 9;
  const dotColor = active ? "#4ade80" : "#22c55e";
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
            <stop offset="0%" stopColor="#4ade80" stopOpacity={glowOpacity} />
            <stop offset="100%" stopColor="#4ade80" stopOpacity="0" />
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

        {/* Dark-green mid ring */}
        <circle cx={cx} cy={cy} r={(rMidOuter + rMidInner) / 2}
          stroke="#166534"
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
