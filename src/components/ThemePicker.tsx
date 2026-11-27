"use client";

import { useState } from "react";
import { cleanThemeName, isValidThemeName, MAX_NEW_THEMES, THEME_GROUPS, THEME_NAME_MAX, type ThemeKindKey } from "@/lib/theme-rules";

type Theme = { id: string; slug: string; name: string; kind: string; status: string };
type Added = { kind: ThemeKindKey; name: string };

const chip =
  "inline-block rounded-full border px-3 py-1 text-sm peer-checked:border-cyan-700 peer-checked:bg-cyan-700 peer-checked:text-white peer-focus-visible:ring-2";

/** Theme chips, with a way to suggest a new one in each group. Suggestions are submitted as `newTheme` = "KIND|Name". */
export default function ThemePicker({ themes, selected, legend }: { themes: Theme[]; selected?: string[]; legend: string }) {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(selected ?? []));
  const [added, setAdded] = useState<Added[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<{ kind: string; text: string } | null>(null);

  const toggle = (slug: string, on: boolean) =>
    setChosen((s) => {
      const next = new Set(s);
      if (on) next.add(slug);
      else next.delete(slug);
      return next;
    });

  const add = (kind: ThemeKindKey) => {
    const name = cleanThemeName(drafts[kind] ?? "");
    if (!name) return;
    const same = (other: string) => other.toLowerCase() === name.toLowerCase();
    const existing = themes.find((t) => same(t.name));
    if (existing) {
      // Already in the list: just select it
      toggle(existing.slug, true);
    } else if (!isValidThemeName(name)) {
      return setProblem({ kind, text: "Use 2 to 40 letters, numbers and ordinary punctuation." });
    } else if (added.some((a) => same(a.name))) {
      return setProblem({ kind, text: "You've already added that one." });
    } else if (added.length >= MAX_NEW_THEMES) {
      return setProblem({ kind, text: `You can suggest up to ${MAX_NEW_THEMES} new themes per event.` });
    } else {
      setAdded((a) => [...a, { kind, name }]);
    }
    setProblem(null);
    setDrafts((d) => ({ ...d, [kind]: "" }));
  };

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">
        {legend} <span className="font-normal text-slate-500">(optional)</span>
      </legend>
      {THEME_GROUPS.map(([kind, label, noun]) => (
        <div key={kind}>
          <div className="mb-1 text-xs font-medium uppercase text-slate-500">
            {label} <span className="font-normal normal-case">(optional)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {themes
              .filter((t) => t.kind === kind)
              .map((t) => (
                <label key={t.id} className="cursor-pointer">
                  <input
                    type="checkbox"
                    name="themes"
                    value={t.slug}
                    checked={chosen.has(t.slug)}
                    onChange={(e) => toggle(t.slug, e.target.checked)}
                    className="peer sr-only"
                  />
                  <span className={chip}>
                    {t.name}
                    {t.status === "PENDING" && " (awaiting approval)"}
                  </span>
                </label>
              ))}
            {added
              .filter((a) => a.kind === kind)
              .map((a) => (
                <span key={a.name} className="inline-flex items-center gap-1 rounded-full border border-dashed border-cyan-700 bg-cyan-50 px-3 py-1 text-sm text-cyan-900">
                  <input type="hidden" name="newTheme" value={`${a.kind}|${a.name}`} />
                  {a.name} (new)
                  <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setAdded((all) => all.filter((x) => x !== a))} className="font-bold">
                    ×
                  </button>
                </span>
              ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              value={drafts[kind] ?? ""}
              onChange={(e) => setDrafts((d) => ({ ...d, [kind]: e.target.value }))}
              onKeyDown={(e) => {
                // Enter adds the chip rather than submitting the whole event
                if (e.key === "Enter") {
                  e.preventDefault();
                  add(kind);
                }
              }}
              maxLength={THEME_NAME_MAX}
              placeholder={`Add another ${noun}`}
              aria-label={`Add another ${noun}`}
              className="w-56 rounded border p-1.5 text-sm"
            />
            <button type="button" onClick={() => add(kind)} className="rounded border px-3 py-1.5 text-sm hover:bg-slate-50">
              Add
            </button>
            {problem?.kind === kind && <span className="text-xs text-red-600">{problem.text}</span>}
          </div>
        </div>
      ))}
      <p className="text-xs text-slate-500">
        New themes show on your event only to you and administrators until an administrator approves them.
      </p>
    </fieldset>
  );
}
