"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MessageSquareIcon } from "lucide-react";
import { fetchChatInbox, fetchUnreadChatCount } from "@/lib/actions/chats";
import {
  appendInbox,
  type ChatList,
  inboxCursor,
  OPEN_CHAT_EVENT,
  type OpenChatDetail,
  refreshInbox,
} from "@/lib/chats";
import type { Side } from "@/lib/notifications";
import { cn } from "@/lib/utils";

// Loaded when the panel first opens, so the chat UI is not part of every page's JavaScript.
const ChatPanel = dynamic(() => import("@/components/chat-panel").then((m) => m.ChatPanel), {
  ssr: false,
  loading: () => <p className="p-4 text-sm text-muted-foreground">Loading chats…</p>,
});


/**
 * Messages button with a dropdown panel. Dispatch OPEN_CHAT_EVENT on window to open it (optionally on one supplier).
 * With `side` (a workspace), it lists and counts only that side's chats.
 */
export function MessagesMenu({
  href,
  variant,
  triggerClassName,
  side,
  viewerId,
  name,
}: {
  href: string;
  side: Side;
  viewerId: string;
  name: string;
  variant: "site" | "workspace";
  triggerClassName: string;
}) {
  const [data, setData] = useState<ChatList | null>(null);
  const [count, setCount] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<OpenChatDetail | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Keeps the last good list when a refresh fails or returns nothing.
  const refresh = useCallback(
    () =>
      fetchChatInbox(null, side)
        .then((next) => {
          if (next?.viewerId === viewerId) setData((d) => (d ? refreshInbox(d, next) : next));
        })
        .catch(() => {
          // Keep the last good list.
        })
        .finally(() => setLoaded(true)),
    [side, viewerId],
  );

  async function more() {
    const last = data?.chats.at(-1);
    if (!last) return;
    try {
      const page = await fetchChatInbox(inboxCursor(last), side);
      if (page?.viewerId === viewerId) setData((d) => (d ? appendInbox(d, page) : d));
    } catch {
      // Keep the list on screen; the button stays so the reader can retry.
    }
  }

  // The header badge while the panel is closed: one small count, not the chats.
  const refreshCount = useCallback(
    () =>
      fetchUnreadChatCount(side)
        .then((n) => {
          if (n !== null) setCount(n);
        })
        .catch(() => {
          // Keep the last count.
        }),
    [side],
  );

  const handled = useCallback(() => setTarget(null), []);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  // On mount, right after the panel closes, and every 30 seconds while it is closed and the tab is visible.
  useEffect(() => {
    if (open) return;
    void refreshCount();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refreshCount();
    }, 30_000);
    return () => clearInterval(id);
  }, [open, refreshCount]);

  // The chats load only while the panel is open.
  useEffect(() => {
    if (!open) return;
    void refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [open, refresh]);

  useEffect(() => {
    if (side !== "buyer") return;
    function onOpenChat(e: Event) {
      e.preventDefault(); // tells the sender that a signed-in menu is listening
      setOpen(true);
      setTarget((e as CustomEvent<OpenChatDetail>).detail ?? null);
    }
    window.addEventListener(OPEN_CHAT_EVENT, onOpenChat);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpenChat);
  }, [side]);

  const unread = open && data ? data.chats.filter((c) => c.unread).length : count;

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Messages, ${unread} unread` : "Messages"}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn("relative", variant === "site" && "flex flex-col items-center gap-0.5", triggerClassName)}
      >
        <MessageSquareIcon className={variant === "site" ? "size-5" : "size-6"} aria-hidden />
        {variant === "site" && <span>Messages</span>}
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-micro leading-4 font-semibold text-primary-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      <Dialog open={open} onOpenChange={(value) => value ? setOpen(true) : close()}>
        <DialogContent className="flex h-[min(42rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
          <DialogTitle className="border-b py-4 pr-12 pl-4">
            {side === "buyer" ? "Buying" : "Selling"} as {name}
          </DialogTitle>
          {data ? (
              <ChatPanel
                data={data}
                refresh={refresh}
                target={target}
                onTargetHandled={handled}
                seeAllHref={href}
                onClose={close}
                onMore={more}
                side={side}
              />
            ) : (
              <div className="flex flex-col gap-3 p-4">
                <p role="status">{loaded ? "Could not load chats." : "Loading chats…"}</p>
                {loaded && <Button onClick={() => void refresh()}>Retry</Button>}
              </div>
            )}
        </DialogContent>
      </Dialog>
    </>
  );
}
