import { connection } from "next/server";
import { computeOwnerSummary } from "@/lib/store";

export async function GET() {
  await connection();
  const summary = computeOwnerSummary();
  return Response.json(summary);
}
