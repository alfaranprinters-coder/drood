"use client";

import Image from "next/image";

interface BrandWordmarkProps {
  variant?: "emerald" | "gold";
  height?: number;
  className?: string;
  priority?: boolean;
}

export function BrandWordmark({
  variant = "emerald",
  height = 36,
  className = "",
  priority = false,
}: BrandWordmarkProps) {
  const src =
    variant === "gold"
      ? "/icons/wordmark-gold.webp"
      : "/icons/wordmark-emerald.webp";
  // Aspect ratio of cropped wordmark is approximately 2.91:1
  const width = Math.round(height * 2.91);

  return (
    <Image
      src={src}
      alt="اِصْلَاحُ وَاِرْشَاد"
      width={width}
      height={height}
      priority={priority}
      className={`h-auto w-auto shrink-0 select-none object-contain ${className}`}
      style={{ height, width: "auto" }}
    />
  );
}
