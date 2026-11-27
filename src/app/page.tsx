import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function Index() {
  redirect((await auth()) ? "/home" : "/login");
}
