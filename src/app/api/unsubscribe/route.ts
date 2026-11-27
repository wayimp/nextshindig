import { redirect } from "next/navigation";
import { unsubscribeDigest } from "@/lib/unsubscribe";

const params = (req: Request) => {
  const q = new URL(req.url).searchParams;
  return { u: q.get("u") ?? "", t: q.get("t") ?? "" };
};

/** RFC 8058 one-click unsubscribe: mail apps POST here directly from the List-Unsubscribe header. */
export async function POST(req: Request) {
  const { u, t } = params(req);
  const ok = await unsubscribeDigest(u, t);
  return ok ? new Response("Unsubscribed", { status: 200 }) : new Response("Invalid link", { status: 400 });
}

/** A plain visit (or a link scanner) never changes anything: it just shows the confirmation page. */
export async function GET(req: Request) {
  const { u, t } = params(req);
  redirect(`/unsubscribe?${new URLSearchParams({ u, t })}`);
}
