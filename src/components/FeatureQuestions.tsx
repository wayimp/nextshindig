import { FEATURES } from "@/lib/singles";

const OPTIONS = [
  ["yes", "Yes"],
  ["maybe", "Maybe"],
  ["no", "No"],
] as const;

/**
 * The Yes / Maybe / No questions an organizer must answer. `answers` pre-fills them when editing;
 * leave it undefined for a new event so nothing is answered for the organizer.
 */
export default function FeatureQuestions({ legend, answers }: { legend: string; answers?: { yes: string[]; maybe: string[] } }) {
  return (
    <fieldset className="space-y-2 rounded border p-3">
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      <p className="text-xs text-slate-600">
        Many members, including homeschooling families, choose events by these, so please answer every one honestly. Choose{" "}
        <strong>Maybe</strong> if you aren&apos;t planning or providing it but it could happen and isn&apos;t prohibited, for
        example if some guests might bring their own drinks.
      </p>
      {FEATURES.map(([key, , question]) => {
        const current = answers ? (answers.yes.includes(key) ? "yes" : answers.maybe.includes(key) ? "maybe" : "no") : null;
        return (
          <div key={key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="max-w-md">{question}</span>
            <span className="flex gap-4">
              {OPTIONS.map(([value, label]) => (
                <label key={value} className="flex items-center gap-1">
                  <input type="radio" name={`feature_${key}`} value={value} required defaultChecked={current === value} />
                  {label}
                </label>
              ))}
            </span>
          </div>
        );
      })}
    </fieldset>
  );
}
