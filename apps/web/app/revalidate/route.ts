import { revalidateTag } from "next/cache";
import { envValue } from "../../lib/env";

export async function POST(request: Request) {
  const secret = envValue("REVALIDATE_SECRET");
  if (!secret || request.headers.get("x-revalidate-secret") !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }
  revalidateTag("catalog", { expire: 0 });
  return new Response(null, { status: 204 });
}
