"use client";
import { useState } from "react";

export default function SiteIcon({ domain, size = 16 }: { domain: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const letter = (domain || "?").charAt(0).toUpperCase();
  if (failed) {
    return (
      <span
        className="inline-flex items-center justify-center rounded bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
        style={{ width: size, height: size, fontSize: Math.max(10, size - 4) }}
      >
        {letter}
      </span>
    );
  }
  return (
    <img
      src={`/api/favicon?domain=${domain}`}
      alt=""
      width={size}
      height={size}
      className="rounded"
      onError={() => setFailed(true)}
      onLoad={(e) => {
        const img = e.currentTarget;
        if (img.naturalWidth === 0) setFailed(true);
      }}
    />
  );
}