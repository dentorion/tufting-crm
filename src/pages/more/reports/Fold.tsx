import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Подробности, свёрнутые под строкой рапорта. */
export const Fold = ({ label, children }: { label: string; children: ReactNode }) => (
  <details className="group mt-2">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-accent">
      {label}
      <ChevronDown aria-hidden className="size-4 transition group-open:rotate-180" />
    </summary>
    {children}
  </details>
);
