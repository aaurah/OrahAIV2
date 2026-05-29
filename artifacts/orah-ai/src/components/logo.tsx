import { useEffect, useState } from "react";

interface LogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
}

export function Logo({ size = "md", showText = true }: LogoProps) {
  const [tick, setTick] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => !t), 900);
    return () => clearInterval(id);
  }, []);

  const dims = {
    sm: { ring: 32, letter: 20, text: "text-base", gap: "gap-2" },
    md: { ring: 40, letter: 24, text: "text-lg", gap: "gap-2.5" },
    lg: { ring: 56, letter: 34, text: "text-2xl", gap: "gap-3" },
  }[size];

  return (
    <div className={`flex items-center ${dims.gap} select-none`}>
      {/* Animated O ring */}
      <div
        className="relative flex-shrink-0 flex items-center justify-center"
        style={{ width: dims.ring, height: dims.ring }}
      >
        {/* Outer pulse ring */}
        <span
          className="absolute inset-0 rounded-full"
          style={{
            background: "transparent",
            border: "2px solid #22c55e",
            borderRadius: "50%",
            opacity: tick ? 0.15 : 0.55,
            transform: tick ? "scale(1.35)" : "scale(1.0)",
            transition: "opacity 0.9s ease, transform 0.9s ease",
          }}
        />
        {/* Mid glow ring */}
        <span
          className="absolute rounded-full"
          style={{
            inset: 3,
            background: "transparent",
            border: "1.5px solid #4ade80",
            borderRadius: "50%",
            opacity: tick ? 0.6 : 1,
            boxShadow: tick
              ? "0 0 6px 1px #22c55e80"
              : "0 0 14px 4px #22c55ecc",
            transition: "opacity 0.9s ease, box-shadow 0.9s ease",
          }}
        />
        {/* Inner fill */}
        <span
          className="absolute rounded-full"
          style={{
            inset: 6,
            background: tick
              ? "rgba(34,197,94,0.08)"
              : "rgba(34,197,94,0.18)",
            borderRadius: "50%",
            transition: "background 0.9s ease",
          }}
        />
        {/* The letter O */}
        <span
          className="relative z-10 font-black leading-none"
          style={{
            fontSize: dims.letter,
            color: tick ? "#4ade80" : "#86efac",
            textShadow: tick
              ? "0 0 8px #22c55e, 0 0 16px #22c55e80"
              : "0 0 14px #22c55e, 0 0 30px #22c55ecc, 0 0 50px #22c55e40",
            transition: "color 0.9s ease, text-shadow 0.9s ease",
            fontFamily: "var(--font-sans, sans-serif)",
          }}
        >
          O
        </span>
      </div>

      {/* "rahAI" text */}
      {showText && (
        <span
          className={`font-bold tracking-tight text-foreground ${dims.text}`}
          style={{ letterSpacing: "-0.02em" }}
        >
          rah<span className="text-[#4ade80]">AI</span>
        </span>
      )}
    </div>
  );
}
