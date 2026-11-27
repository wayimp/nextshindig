"use client";

import { useState } from "react";

export default function CopyLinkButton() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split("?")[0]);
      setState("copied");
    } catch {
      setState("failed"); // clipboard can be blocked (insecure context, permissions)
    }
    setTimeout(() => setState("idle"), 2000);
  };

  return (
    <button onClick={copy} className="rounded border px-4 py-2 text-sm hover:bg-slate-50" aria-live="polite">
      {state === "copied" ? "Link copied" : state === "failed" ? "Couldn't copy" : "Copy link"}
    </button>
  );
}
