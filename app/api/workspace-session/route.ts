import { getSessionUser } from "@/lib/auth";
import { sessionKey } from "@/lib/workspaces";

/** Recheck the active identity after another tab changes cookies. Never return a token. */
export async function GET() {
  const user = await getSessionUser();
  return Response.json({ key: sessionKey(user) }, {
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
