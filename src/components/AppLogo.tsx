"use client";

import Image from "next/image";

interface AppLogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

export function AppLogo({
  size = 44,
  className = "",
  priority = false,
}: AppLogoProps) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/icons/logo-256.webp"
        alt="اصلاح و ارشاد"
        width={size}
        height={size}
        priority={priority}
        className="h-full w-full object-contain drop-shadow-[0_2px_6px_rgba(11,59,36,0.28)]"
      />
    </div>
  );
}
