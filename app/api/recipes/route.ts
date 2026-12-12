import { connection } from "next/server";
import { readStore } from "@/lib/store";

export async function GET() {
  await connection();
  const store = readStore();
  return Response.json({
    recipes: store.recipes,
    cachedAt: new Date().toISOString(),
  });
}
