"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function SubmitButton({ children, pending, className = "btn-primary", ...rest }: { children: ReactNode; pending?: ReactNode; className?: string; name?: string; value?: string; formAction?: (fd: FormData) => void | Promise<void> }) {
  const { pending: isPending } = useFormStatus();
  return (
    <button type="submit" disabled={isPending} className={className} {...rest}>
      {isPending ? (pending ?? "…") : children}
    </button>
  );
}
