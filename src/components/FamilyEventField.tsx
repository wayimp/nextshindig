/** Marks a gathering that whole families attend, where young singles mingle with parents nearby. */
export default function FamilyEventField({ checked }: { checked?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name="familyEvent" defaultChecked={checked} className="mt-1" />
      <span>
        <strong>Family gathering:</strong> whole families attend, and parents are present while young adults socialize.
        <span className="block text-xs text-slate-500">
          The age range above is for the young singles the event welcomes; parents and siblings of any age may come along.
        </span>
      </span>
    </label>
  );
}
