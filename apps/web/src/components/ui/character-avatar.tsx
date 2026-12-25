import { getClassColor } from "@/lib/format/wow";

interface CharacterAvatarProps {
  avatarUrl: string | null;
  firstName: string;
  surname: string;
  classFile: string;
  isHardcore?: boolean;
  isFallen?: boolean;
  sizeClass?: string;
  borderClass?: string;
  textClass?: string;
  imgClassName?: string;
}

export function CharacterAvatar({
  avatarUrl,
  firstName,
  surname,
  classFile,
  isHardcore = false,
  isFallen = false,
  sizeClass = "h-11 w-11",
  borderClass,
  textClass = "text-sm font-semibold",
  imgClassName = "",
}: CharacterAvatarProps) {
  const classColor = getClassColor(classFile);
  const resolvedBorder =
    borderClass ??
    (isFallen
      ? "border-red-600/80"
      : isHardcore
        ? "border-red-500/70"
        : "border-[var(--border-brass)]/70");

  return (
    <div
      className={`shrink-0 overflow-hidden rounded-full border-2 bg-[var(--bg-canvas)] ${sizeClass} ${resolvedBorder}`}
    >
      {avatarUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={avatarUrl}
          alt={`${firstName} ${surname}`}
          className={`h-full w-full object-cover ${isFallen ? "grayscale" : ""} ${imgClassName}`.trim()}
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center ${textClass}`}
          style={{ color: classColor }}
        >
          {firstName.slice(0, 1).toUpperCase()}
        </div>
      )}
    </div>
  );
}
