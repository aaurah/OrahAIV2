import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    // heartbeat: beat1 → rest → beat2 → long pause → repeat
    const pattern = [0, 1, 0, 1, 0, 0, 0];
    let step = 0;
    const id = setInterval(() => {
      step = (step + 1) % pattern.length;
      setBeat(pattern[step]);
    }, 160);
    return () => clearInterval(id);
  }, []);

  const dims = {
    sm: { ring: 28, fontSize: 15, dot: 5, text: "text-base" },
    md: { ring: 36, fontSize: 20, dot: 6, text: "text-lg" },
    lg: { ring: 50, fontSize: 28, dot: 9, text: "text-2xl" },
  }[size];

  const active = beat === 1;

  return (
    <div className="flex items-center gap-1.5 select-none">
      {/* O circle */}
      <div
        className="relative flex-shrink-0 flex items-center justify-center rounded-full border-2"
        style={{
          width: dims.ring,
          height: dims.ring,
          borderColor: "#22c55e",
          background: "rgba(34,197,94,0.07)",
        }}
      >
        {/* Heartbeat dot */}
        <span
          style={{
            display: "block",
            width: active ? dims.dot + 3 : dims.dot,
            height: active ? dims.dot + 3 : dims.dot,
            borderRadius: "50%",
            background: active ? "#4ade80" : "#166534",
            boxShadow: active
              ? "0 0 0 3px rgba(34,197,94,0.25), 0 0 10px 3px rgba(34,197,94,0.6)"
              : "none",
            transition: "width 0.06s ease, height 0.06s ease, background 0.06s ease, box-shadow 0.06s ease",
          }}
        />
      </div>

      {/* rahAI */}
      {showText && (
        <span
          className={`font-bold text-foreground ${dims.text}`}
          style={{ letterSpacing: "-0.02em" }}
        >
          rah<span style={{ color: "#4ade80" }}>AI</span>
        </span>
      )}
    </div>
  );
}
