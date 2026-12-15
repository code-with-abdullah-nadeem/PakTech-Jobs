import React from "react";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "full" | "icon";
}

/**
 * Wordmark-led logo. The mark is a flag-green tile holding a tab-stop bracket —
 * a nod to code and to a listing's left edge — drawn, not a stock icon.
 */
export function Logo({ className = "", size = "md", variant = "full" }: LogoProps) {
  const s = { sm: { icon: 22, text: 15 }, md: { icon: 26, text: 18 }, lg: { icon: 36, text: 24 } }[size];

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg width={s.icon} height={s.icon} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="#0e4d36" />
        <path d="M12 8h-3v16h3" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M15 12h8M15 16h6M15 20h8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      {variant === "full" && (
        <span className="text-foreground" style={{ fontSize: s.text, fontWeight: 650, letterSpacing: "-0.03em", lineHeight: 1 }}>
          PakTechJobs
        </span>
      )}
    </span>
  );
}
