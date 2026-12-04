import { type NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { loadChatSides } from "@/lib/data/chats";
import { hubFor, MODE_COOKIE, parseMode } from "@/lib/mode";

// One link for every account (`/messages?supplier=…&product=…`, `/messages?c=…`): sends signed-in users to the
// Messages page of the right workspace with the same query, and visitors to sign-in first. A chat opens on the
// viewer's side of it, messaging a supplier is buying, and anything else stays in the workspace last used.
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  const { search, searchParams } = req.nextUrl;
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/messages${search}`)}`, req.url));

  let hub: string = user.role;
  if (user.role !== "admin") {
    const mode = parseMode(req.cookies.get(MODE_COOKIE)?.value);
    if (mode) hub = hubFor(mode);
    const chatId = searchParams.get("c");
    if (chatId) {
      // An unknown chat (or a failed read) keeps the workspace last used; its page then opens nothing.
      const sides = await loadChatSides([chatId]).catch(() => Object.create(null) as Awaited<ReturnType<typeof loadChatSides>>);
      hub = sides[chatId] ?? hub;
    } else if (searchParams.has("supplier")) {
      hub = "buyer";
    }
  }
  return NextResponse.redirect(new URL(`/${hub}/messages${search}`, req.url));
}
