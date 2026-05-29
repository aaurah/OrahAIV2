import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    // heartbeat: two quick beats then long pause
    const pattern = [0, 1, 0, 1, 0, 0, 0, 0];
    let step = 0;
    const id = setInterval(() => {
      step = (step + 1) % pattern.length;
      setBeat(pattern[step]);
    }, 160);
    return () => clearInterval(id);
  }, []);

  const dims = {
    sm: { outer: 30, text: "text-base", gap: "gap-1.5" },
    md: { outer: 42, text: "text-2xl", gap: "gap-2" },
    lg: { outer: 60, text: "text-4xl", gap: "gap-3" },
  }[size];

  const active = beat === 1;
  const o = dims.outer;
  const border = o * 0.14;   // white ring thickness
  const inner = o * 0.52;    // dark inner circle diameter
  const mid = o * 0.32;      // medium dark-green ring diameter
  const dot = o * 0.18;      // green dot diameter

  return (
    <div className={`flex items-center ${dims.gap} select-none`}>
      {/* O ring — white border + concentric inner rings + green dot */}
      <div
        className="relative flex-shrink-0 rounded-full flex items-center justify-center"
        style={{
          width: o,
          height: o,
          border: `${border}px solid #ffffff`,
          background: "#000",
          boxSizing: "border-box",
        }}
      >
        {/* Mid dark-green ring */}
        <div
          className="absolute rounded-full flex items-center justify-center"
          style={{
            width: inner,
            height: inner,
            border: `${Math.max(2, o * 0.065)}px solid #166534`,
            background: "#000",
            boxSizing: "border-box",
          }}
        >
          {/* Centre green dot — heartbeat pulse */}
          <div
            className="rounded-full"
            style={{
              width: active ? dot * 1.35 : dot,
              height: active ? dot * 1.35 : dot,
              background: active ? "#4ade80" : "#22c55e",
              boxShadow: active
                ? `0 0 ${o * 0.22}px ${o * 0.12}px rgba(34,197,94,0.85), 0 0 ${o * 0.5}px ${o * 0.18}px rgba(34,197,94,0.35)`
                : `0 0 ${o * 0.1}px ${o * 0.04}px rgba(34,197,94,0.4)`,
              transition: "width 0.07s ease, height 0.07s ease, background 0.07s ease, box-shadow 0.07s ease",
            }}
          />
        </div>
      </div>

      {/* rahAI text */}
      {showText && (
        <span
          className={`font-bold leading-none text-foreground ${dims.text}`}
          style={{ letterSpacing: "-0.03em" }}
        >
          rah<span style={{ color: "#4ade80" }}>AI</span>
        </span>
      )}
    </div>
  );
}
