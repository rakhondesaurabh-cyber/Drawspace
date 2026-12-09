import Link from "next/link";
import { cn } from "@/lib/utils";

interface DrawspaceLogoProps {
  href?: string;
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
  className?: string;
}

export function DrawspaceLogo({
  href = "/",
  size = "md",
  showTagline = false,
  className,
}: DrawspaceLogoProps) {
  const iconSize = size === "sm" ? 28 : size === "lg" ? 38 : 32;
  const textSize =
    size === "sm" ? "text-[15px]" : size === "lg" ? "text-xl" : "text-[17px]";

  const content = (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <span
        className="relative flex items-center justify-center rounded-lg border border-white/[0.14] bg-zinc-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
        style={{ width: iconSize, height: iconSize }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-[68%] w-[68%]"
          aria-hidden="true"
        >
          <path
            d="M4.5 17.5C6.8 11.5 10.6 7.4 15.6 5.9C18 5.2 19.6 6.8 18.9 9.2C17.4 14 12.2 18.2 6.8 19.2"
            stroke="#F4F4F5"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="17.5" cy="6.6" r="2.1" fill="#38BDF8" />
          <path d="M4.2 19.8L7.1 18.9L5.2 17L4.2 19.8Z" fill="#F4F4F5" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-display font-semibold tracking-tight text-zinc-50",
            textSize
          )}
        >
          Drawspace
        </span>
        {showTagline && (
          <span className="mt-0.5 text-[10px] font-medium tracking-[0.08em] text-zinc-500">
            Canvas Studio
          </span>
        )}
      </span>
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
