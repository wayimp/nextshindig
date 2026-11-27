"use client";

import { useOptimistic, useTransition } from "react";
import { toggleSaved } from "@/app/(app)/events/actions";

type Props = { eventId: string; saved: boolean; variant?: "icon" | "button"; onChange?: (saved: boolean) => void };

/** Save/unsave toggle. Updates immediately and settles to the server's answer. */
export default function SaveButton({ eventId, saved, variant = "button", onChange }: Props) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(saved);

  const click = (e: React.MouseEvent) => {
    e.stopPropagation(); // don't select the card underneath
    start(async () => {
      setOptimistic(!optimistic);
      const res = await toggleSaved(eventId);
      onChange?.(res.saved);
    });
  };

  const label = optimistic ? "Saved" : "Save";
  if (variant === "icon") {
    return (
      <button
        onClick={click}
        disabled={pending}
        aria-pressed={optimistic}
        aria-label={optimistic ? "Remove from saved events" : "Save event"}
        className={`text-xl leading-none ${optimistic ? "text-amber-500" : "text-slate-300 hover:text-amber-400"}`}
      >
        {optimistic ? "★" : "☆"}
      </button>
    );
  }
  return (
    <button
      onClick={click}
      disabled={pending}
      aria-pressed={optimistic}
      className={`rounded border px-4 py-2 text-sm ${optimistic ? "border-amber-400 bg-amber-50 text-amber-800" : "hover:bg-slate-50"}`}
    >
      {optimistic ? "★" : "☆"} {label}
    </button>
  );
}
