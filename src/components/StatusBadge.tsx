const STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
};
const LABELS: Record<string, string> = {
  PENDING: "Awaiting review",
  APPROVED: "Live",
  REJECTED: "Not approved",
};

export default function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLES[status]}`}>{LABELS[status] ?? status}</span>;
}
