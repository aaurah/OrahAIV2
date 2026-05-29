import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [bright, setBright] = useState(true);

  useEffect(() => {
    const id = setInterval(() => setBright((b) => !b), 800);
    return () => clearInterval(id);
  }, []);

  const dims = {
    sm: { ring: 28, fontSize: 15, text: "text-base" },
    md: { ring: 36, fontSize: 20, text: "text-lg" },
    lg: { ring: 50, fontSize: 28, text: "text-2xl" },
  }[size];

  return (
    <div className="flex items-center gap-1.5 select-none">
      {/* O circle */}
      <div
        className="relative flex-shrink-0 flex items-center justify-center rounded-full border-2"
        style={{
          width: dims.ring,
          height: dims.ring,
          borderColor: bright ? "#22c55e" : "#15803d",
          background: bright
            ? "rgba(34,197,94,0.18)"
            : "rgba(34,197,94,0.05)",
          boxShadow: bright
            ? "inset 0 0 10px 3px rgba(34,197,94,0.5), 0 0 8px 2px rgba(34,197,94,0.3)"
            : "inset 0 0 4px 1px rgba(34,197,94,0.1)",
          transition: "background 0.8s ease, border-color 0.8s ease, box-shadow 0.8s ease",
        }}
      >
        <span
          className="font-black leading-none"
          style={{
            fontSize: dims.fontSize,
            color: bright ? "#4ade80" : "#166534",
            textShadow: bright
              ? "0 0 8px #22c55e, 0 0 18px #22c55e"
              : "none",
            transition: "color 0.8s ease, text-shadow 0.8s ease",
            fontFamily: "var(--font-sans, sans-serif)",
          }}
        >
          O
        </span>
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
