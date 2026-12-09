import { AVATAR_PRESETS } from "@drawspace/shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, getInitials } from "@/lib/utils";

interface PlayerAvatarProps {
  username: string;
  avatarUrl?: string | null;
  className?: string;
  ringColor?: string;
  isSpeaking?: boolean;
}

export function PlayerAvatar({
  username,
  avatarUrl,
  className,
  ringColor,
  isSpeaking = false,
}: PlayerAvatarProps) {
  const presetId = avatarUrl?.startsWith("preset:")
    ? avatarUrl.slice("preset:".length)
    : null;
  const preset = presetId
    ? AVATAR_PRESETS.find((item) => item.id === presetId)
    : null;

  return (
    <Avatar
      className={cn(
        "transition-all duration-200",
        isSpeaking && "ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#0B0F1A]",
        className
      )}
      style={
        !isSpeaking && ringColor
          ? { boxShadow: `0 0 0 2px ${ringColor}` }
          : undefined
      }
    >
      {preset ? (
        <span
          className="flex h-full w-full items-center justify-center text-base"
          style={{
            background: `linear-gradient(135deg, ${preset.gradient[0]}, ${preset.gradient[1]})`,
          }}
        >
          {preset.icon}
        </span>
      ) : avatarUrl ? (
        <AvatarImage src={avatarUrl} alt={username} />
      ) : null}
      <AvatarFallback>{getInitials(username)}</AvatarFallback>
    </Avatar>
  );
}
