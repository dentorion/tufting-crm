import type { UserIcon as Icon } from "../../shared/domain";

/** Силуэты в одном стиле, сетка 24×24. Различаются причёской и плечами, чтобы узнавать их и в мелком размере. */
const SHAPES: Record<Icon | "neutral", string> = {
  neutral: "M12 3.2a4.6 4.6 0 1 0 0 9.200a4.6 4.6 0 1 0 0-9.200zM3.6 21.500c0-4.6 3.5-7.3 8.4-7.300s8.4 2.7 8.4 7.300z",
  man: "M7.6 8.6V6.4C7.6 3.6 9.4 2 12.3 2c1.3 0 2.2.3 2.9.9 1 .2 1.5 1.2 1.3 2.5l-.1 3.2c-.2 2.9-1.9 5-4.4 5s-4.2-2.1-4.4-5zM1.8 21.500v-1.300c0-2.7 1.5-4.2 4.2-4.900l3.2-.8 2.8 3.3 2.8-3.3 3.2.8c2.7.7 4.2 2.2 4.2 4.900v1.300z",
  woman:
    "M12 1.8c-3.9 0-5.9 2.6-6 6-.1 3-.4 5.3-2 7.3 1.9.9 4 .9 5.6.2v-2.500c-1.3-.9-2-2.5-2-4.3 2.4-.2 4.3-1.1 5.4-2.6.7 1.3 1.9 2.1 3.4 2.4-.1 1.9-.8 3.6-2 4.500v2.500c1.6.7 3.7.7 5.6-.2-1.6-2-1.9-4.3-2-7.3-.1-3.4-2.1-6-6-6zM4.8 21.500c0-2.6 1.3-4.2 3.9-4.9.8 1 2 1.6 3.3 1.600s2.5-.6 3.3-1.600c2.6.7 3.9 2.3 3.9 4.900z",
};

/** Силуэт человека на янтарном круге. Не выбран: нейтральный. className: размер круга. */
export const UserIcon = ({ icon, className }: { icon: Icon | null; className: string }) => (
  <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-accent text-on-accent ${className}`}>
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-[66%]">
      <path d={SHAPES[icon ?? "neutral"]} />
    </svg>
  </span>
);
