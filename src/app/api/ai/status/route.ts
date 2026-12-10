import { connection } from "next/server";
import { AI_MODEL, aiEnabled } from "@/lib/ai/server";

export async function GET() {
  await connection(); // read the key at request time, not at build time
  return Response.json({ live: aiEnabled(), model: AI_MODEL });
}
