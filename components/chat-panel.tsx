"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftIcon, FileTextIcon, HandshakeIcon, InfoIcon, MessageSquareIcon, SendIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Notice } from "@/components/common";
import { AgreementCard } from "@/components/agreement-card";
import { OfferAnswerView, OfferCardView } from "@/components/offer-card";
import { OfferForm, type OfferInitial } from "@/components/offer-form";
import { RfqCardView } from "@/components/rfq-card";
import { RfqMessageForm } from "@/components/rfq-message-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  confirmAgreement,
  fetchChatInbox,
  fetchChatThread,
  fetchOlderMessages,
  markChatRead,
  respondChatOffer,
  sendDirectMessage,
  updateAgreement,
} from "@/lib/actions/chats";
import { requestBalance, startAgreementCheckout, startBalanceCheckout } from "@/lib/actions/orders";
import { dealOrder, latestAgreement } from "@/lib/agreements";
import { sendRfqMessage } from "@/lib/actions/deals";
import {
  type Chat,
  type ChatFilter,
  type ChatList,
  type ChatSummary,
  type ChatThread,
  type OpenChatDetail,
  type RfqProduct,
  appendInbox,
  emptyThread,
  filterChats,
  inboxCursor,
  mergeMessages,
  messageCursor,
  refreshInbox,
  refreshThread,
} from "@/lib/chats";
import { date, dateTime, php, qty, unitWord } from "@/lib/format";
import { type ChatOffer, isProposal, offerStatus, openOffer } from "@/lib/offers";
import type { PaymentMethod } from "@/lib/payments/types";
import { createClient } from "@/lib/supabase/client";
import { messageSchema } from "@/lib/validation/forms";
import { cn } from "@/lib/utils";

const NETWORK_ERROR = "Could not reach the server. Check your connection and try again.";

// Same Philippine time zone as lib/format.ts, so bubble times agree with the day separators.
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" });

/** now, 5m, 3h, 2d; a week or older shows the date. */
function ago(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d` : date(iso);
}

function Avatar({ name, className }: { name: string; className: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground",
        className,
      )}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

function Pill({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full px-3 py-1 text-sm",
        pressed ? "bg-accent font-semibold text-primary" : "text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

const FILTER_LABEL: Record<ChatFilter, string> = {
  all: "All",
  unread: "Unread",
  buyers: "Buyers",
  suppliers: "Suppliers",
  negotiations: "Negotiations",
};

/** Local draft chat for a supplier with no conversation yet. It is saved on the first message or RFQ. */
function draftFor(supplierId: string, name: string): Chat {
  return {
    id: `draft:${supplierId}`,
    kind: "direct",
    side: "buyer",
    name,
    subtitle: "",
    conversationId: null,
    rfqId: null,
    supplierId,
    href: `/suppliers/${supplierId}`,
    closed: false,
    unread: false,
    lastAt: null,
    lastBody: null,
    negotiation: false,
    ...emptyThread(new Date().toISOString()),
  };
}

/** Only a buyer's own direct chat with a supplier takes a private RFQ. */
const takesRfq = (c: ChatSummary) => c.kind === "direct" && c.side === "buyer";

/** Offers need a saved direct chat (not a draft, not a request-board thread). */
const takesOffers = (c: ChatSummary) => c.kind === "direct" && c.conversationId !== null;

/** "Your offer", "Supplier's counteroffer", "Buyer's offer". */
function offerTitle(chat: Chat, offer: ChatOffer, viewerId: string): string {
  const who = offer.actorId === viewerId ? "Your" : chat.side === "buyer" ? "Supplier's" : "Buyer's";
  return `${who} ${offer.action === "counter" ? "counteroffer" : "offer"}`;
}

/** "You", "Supplier" or "Buyer" for an offer's actor. */
const actorName = (chat: Chat, offer: ChatOffer, viewerId: string) =>
  offer.actorId === viewerId ? "You" : chat.side === "buyer" ? "Supplier" : "Buyer";

const ANSWER_VERB: Record<string, string> = { accept: "accepted", reject: "rejected", withdraw: "withdrew" };
const PROPOSAL_VERB: Record<string, string> = { offer: "offered", counter: "countered" };

/** Prefill for a new offer: the latest offer in the chat, else the latest RFQ, else blank. */
function newOfferInitial(chat: Chat): OfferInitial {
  const last = chat.offers.filter(isProposal).at(-1);
  if (last) return offerInitialFrom(last);
  const rfq = chat.latestRfq;
  return {
    productName: rfq?.productName ?? "",
    productType: rfq?.productType ?? "",
    specs: rfq?.specs ?? "",
    unit: rfq?.unit ?? "pcs",
    quantity: rfq?.quantity ?? 1,
    unitPriceCentavos: rfq?.targetPriceCentavos ?? null,
    shippingFeeCentavos: null,
    leadDays: null,
    downpaymentBps: null,
    paymentTerms: "",
    conditions: rfq?.notes ?? "",
  };
}

const offerInitialFrom = (o: ChatOffer): OfferInitial => ({
  productName: o.productName,
  productType: o.productType,
  specs: o.specs,
  unit: o.unit,
  quantity: o.quantity,
  unitPriceCentavos: o.unitPriceCentavos,
  shippingFeeCentavos: o.shippingFeeCentavos,
  leadDays: o.leadDays,
  downpaymentBps: o.downpaymentBps,
  paymentTerms: o.paymentTerms,
  conditions: o.conditions,
});

type OfferFormState = { relatedOfferId: string | null; heading: string; initial: OfferInitial } | null;

type SendResult = { ok: true; conversationId?: string } | { ok: false; error: string };

// RFQ chats carry an rfqId and direct chats never do, so that field picks the action.
function deliver(chat: Chat, body: string, idempotencyKey: string): Promise<SendResult> {
  return chat.rfqId !== null
    ? sendRfqMessage(chat.rfqId, chat.supplierId, { body }, idempotencyKey)
    : sendDirectMessage(
        { conversationId: chat.conversationId, supplierId: chat.conversationId ? null : chat.supplierId },
        { body },
        idempotencyKey,
      );
}

function Composer({
  chat,
  draft,
  refresh,
  onSent,
}: {
  chat: Chat;
  draft: boolean;
  refresh: () => Promise<void>;
  onSent: (conversationId: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  // Reused on retry so the server does not store a message twice; cleared only after a successful send.
  const key = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  if (chat.closed) return <Notice>Messaging is closed for this request.</Notice>;

  async function send() {
    const body = text.trim();
    if (!body || busy.current) return;
    const parsed = messageSchema.safeParse({ body });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check your message.");
      return;
    }
    busy.current = true;
    setSending(true);
    let res: SendResult | null = null;
    try {
      res = await deliver(chat, body, (key.current ??= crypto.randomUUID()));
    } catch {
      toast.error(NETWORK_ERROR);
    }
    if (res && !res.ok) toast.error(res.error);
    if (res?.ok) {
      setText("");
      key.current = null;
      await refresh();
      onSent(res.conversationId ?? null);
    }
    busy.current = false;
    setSending(false);
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      className="flex items-end gap-2"
    >
      <Textarea
        aria-label="Message"
        name="body"
        rows={1}
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={draft ? "Send a message to start this chat." : "Write a message…"}
        className="max-h-40 min-h-9 min-w-0 flex-1 resize-none"
        onKeyDown={(e) => {
          // Enter sends, Shift+Enter adds a line. Enter never adds a line, so an empty Enter does nothing.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!sending && text.trim()) formRef.current?.requestSubmit();
        }}
      />
      <Button type="submit" size="icon-lg" aria-label="Send message" disabled={sending} className="rounded-full">
        <SendIcon aria-hidden />
      </Button>
    </form>
  );
}

type RfqDefaults = { city: string; province: string };
type RfqState = { product: RfqProduct | null } | null;

/**
 * Which chat is open, the draft for a supplier with no chat yet, and the RFQ form, shared by the
 * dropdown and the full page. Also marks chats read and handles open requests from outside.
 */
function useChatSelection(
  data: ChatList,
  refresh: () => Promise<void>,
  target: OpenChatDetail | null,
  onTargetHandled?: () => void,
) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Chat | null>(null);
  const [rfq, setRfq] = useState<RfqState>(null);

  // The open chat's messages and offers; the list only carries summaries. One chat at a time.
  const [loaded, setLoaded] = useState<{ chatId: string; thread: ChatThread } | null>(null);
  const [olderPending, setOlderPending] = useState(false);
  // Quick retries while a chat has not loaded at all (the list refresh that also retries can be far off).
  const [retry, setRetry] = useState({ chatId: "", n: 0 });
  const olderBusy = useRef(false);

  const isDraft = !!draft && draft.id === openId;
  const summary = isDraft ? draft : data.chats.find((c) => c.id === openId);
  const thread = loaded?.chatId === openId ? loaded.thread : null;
  const open: Chat | null = !summary ? null : isDraft ? draft : { ...summary, ...(thread ?? emptyThread(data.loadedAt)) };
  const openKey = open?.id ?? null;
  const openUnread = open?.unread ?? false;
  const loading = !!open && !isDraft && !thread;

  // Loads the open chat's newest page, and again whenever the list refreshes (poll, realtime, after a send).
  const retryN = retry.chatId === openKey ? retry.n : 0;
  const loadedId = useRef<string | null>(null);
  useEffect(() => {
    loadedId.current = loaded?.chatId ?? null;
  }, [loaded]);
  useEffect(() => {
    if (!openKey || isDraft) return;
    let stale = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      // Only while nothing is shown yet for this chat; afterwards the next list refresh retries.
      if (stale || retryN >= 3 || loadedId.current === openKey) return;
      timer = setTimeout(() => setRetry({ chatId: openKey, n: retryN + 1 }), 1500);
    };
    fetchChatThread(openKey)
      .then((fresh) => {
        if (stale) return;
        if (!fresh) return again();
        setLoaded((cur) =>
          cur?.chatId === openKey
            ? { chatId: openKey, thread: refreshThread(cur.thread, fresh) }
            : { chatId: openKey, thread: fresh },
        );
      })
      .catch(() => {
        // Keep what is shown; retry soon if this chat has not loaded yet.
        again();
      });
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [openKey, isDraft, data.loadedAt, retryN]);

  const loadOlder = useCallback(async () => {
    const chatId = loaded?.chatId;
    const oldest = loaded?.thread.messages[0];
    if (!chatId || !oldest || !loaded.thread.hasOlder || olderBusy.current) return;
    olderBusy.current = true;
    setOlderPending(true);
    try {
      const older = await fetchOlderMessages(chatId, messageCursor(oldest));
      if (older) {
        setLoaded((cur) =>
          cur?.chatId === chatId
            ? {
                chatId,
                thread: { ...cur.thread, messages: mergeMessages(older.messages, cur.thread.messages), hasOlder: older.hasOlder },
              }
            : cur,
        );
      }
    } catch {
      // Keep what is shown; the button stays so the reader can retry.
    } finally {
      olderBusy.current = false;
      setOlderPending(false);
    }
  }, [loaded]);

  // Opens a chat by id, or the supplier's direct chat (a draft when there is none). Own business never opens a draft.
  useEffect(() => {
    if (!target) return;
    // The target is an external open request from the parent, so syncing it into state here is intended.
    /* eslint-disable react-hooks/set-state-in-effect -- external open request; the parent clears it via onTargetHandled */
    if (target.chatId) {
      if (data.chats.some((c) => c.id === target.chatId)) {
        setDraft(null);
        setOpenId(target.chatId);
      }
    } else if (target.supplierId) {
      const supplierId = target.supplierId;
      if (supplierId === data.supplierId) {
        toast.error("This is your own business.");
      } else {
        const existing = data.chats.find((c) => takesRfq(c) && c.supplierId === supplierId);
        const created = existing ? null : draftFor(supplierId, target.supplierName ?? "Supplier");
        setDraft(created);
        setOpenId((existing ?? created)!.id);
        setRfq(target.rfq ?? null);
      }
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    onTargetHandled?.();
  }, [target, data, onTargetHandled]);

  // Marks an unread chat as read once. Stays unread on failure; the effect only reruns when the chat or its flag changes.
  useEffect(() => {
    if (!openKey || !openUnread) return;
    void (async () => {
      try {
        await markChatRead(openKey);
        await refresh();
      } catch {
        // Still unread; opening the chat again retries.
      }
    })();
  }, [openKey, openUnread, refresh]);

  const select = useCallback((id: string | null) => {
    setOpenId(id);
    setDraft(null);
    setRfq(null);
  }, []);

  // A draft becomes the real conversation once its first message is saved.
  const sent = useCallback((chatId: string, conversationId: string | null) => {
    if (!conversationId) return;
    setDraft((d) => (d?.id === chatId ? null : d));
    setOpenId((cur) => (cur === chatId ? conversationId : cur));
  }, []);

  return { open, isDraft, select, sent, rfq, setRfq, loading, loadOlder, olderPending };
}

type Selection = ReturnType<typeof useChatSelection>;

function ChatListPane({
  data,
  selectedId,
  onOpen,
  rows,
  onClose,
  seeAllHref,
  hasMore,
  onMore,
  side = null,
}: {
  data: ChatList;
  selectedId: string | null;
  onOpen: (id: string) => void;
  rows: React.RefObject<Map<string, HTMLButtonElement>>;
  onClose?: () => void;
  seeAllHref?: string;
  hasMore: boolean;
  onMore?: () => void | Promise<void>;
  side?: ChatSummary["side"] | null;
}) {
  const [loadingMore, setLoadingMore] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("all");
  const shown = filterChats(data.chats, query, filter);
  // Buyers/Suppliers only mean something to accounts that also sell, and not in a one-side inbox.
  const filters: ChatFilter[] = data.supplierId && !side
    ? ["all", "unread", "buyers", "suppliers", "negotiations"]
    : ["all", "unread", "negotiations"];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-2xl font-bold">{side ? "Conversations" : "Chats"}</h2>
          {onClose && (
            <Button type="button" variant="ghost" size="icon" aria-label="Close messages" onClick={onClose}>
              <XIcon aria-hidden />
            </Button>
          )}
        </div>
        <Input
          type="search"
          aria-label="Search chats"
          placeholder="Search chats"
          className="rounded-full"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {filters.map((f) => (
            <Pill key={f} pressed={filter === f} onClick={() => setFilter(f)}>
              {FILTER_LABEL[f]}
            </Pill>
          ))}
        </div>
      </div>

      {shown.length ? (
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
          {shown.map((c) => {
            const at = c.lastAt;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  ref={(el) => {
                    if (el) rows.current.set(c.id, el);
                    else rows.current.delete(c.id);
                  }}
                  aria-current={selectedId === c.id || undefined}
                  onClick={() => onOpen(c.id)}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50",
                    selectedId === c.id && "bg-muted",
                  )}
                >
                  <Avatar name={c.name} className="size-12 text-base" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-normal")}>{c.name}</span>
                    {c.kind === "rfq" && <span className="truncate text-xs text-muted-foreground">{c.subtitle}</span>}
                    <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "text-muted-foreground")}>
                      {c.lastBody ?? "No messages yet"}
                      {at && (
                        <>
                          {" · "}
                          <time dateTime={at} suppressHydrationWarning>
                            {ago(at)}
                          </time>
                        </>
                      )}
                    </span>
                  </span>
                  {c.unread && (
                    <>
                      <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-primary" />
                      <span className="sr-only">Unread</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="min-h-0 flex-1 p-4 text-center text-sm text-muted-foreground">
          {data.chats.length
            ? "No chats match."
            : side === "buyer"
              ? "No conversations yet. Use Message supplier or Ask for a Quote on any supplier to start one."
              : side === "supplier"
                ? "No conversations yet. Buyers message you from your storefront or from a quote request."
                : "No chats yet. Use Message supplier or Ask for a Quote on any supplier to start one."}
        </p>
      )}

      {hasMore && onMore && (
        <div className="shrink-0 border-t p-3 text-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              try {
                await onMore();
              } finally {
                setLoadingMore(false);
              }
            }}
          >
            {loadingMore ? "Loading…" : "Show Older Chats"}
          </Button>
        </div>
      )}

      {seeAllHref && (
        <div className="shrink-0 border-t p-3 text-center">
          <Link href={seeAllHref} onClick={() => onClose?.()} className="text-sm font-medium text-primary hover:underline">
            See All in Messages
          </Link>
        </div>
      )}
    </div>
  );
}

function ChatThreadPane({
  data,
  chat,
  sel,
  refresh,
  rfqDefaults,
  onBack,
  backClassName,
  linkClassName,
  onClose,
}: {
  data: ChatList;
  chat: Chat;
  sel: Selection;
  refresh: () => Promise<void>;
  rfqDefaults: RfqDefaults;
  onBack: () => void;
  backClassName?: string;
  /** Extra classes for the header's profile link (the full page hides it where the details panel shows it). */
  linkClassName?: string;
  onClose?: () => void;
}) {
  const log = useRef<HTMLDivElement>(null);
  const [offerForm, setOfferForm] = useState<OfferFormState>(null);
  const [answering, setAnswering] = useState(false);
  // One key per offer and answer, reused on retry so the server records the answer once.
  const answerKeys = useRef(new Map<string, string>());
  const now = Date.parse(chat.loadedAt);
  const open = openOffer(chat.offers, now);
  const byId = new Map(chat.offers.map((o) => [o.id, o]));
  const newestId = chat.messages.at(-1)?.id;
  const oldestId = chat.messages[0]?.id;
  // Distance from the bottom, saved when older messages are requested so the reader keeps their place.
  const fromBottom = useRef<number | null>(null);

  // Opens on the newest message: when a chat is opened, and when a newer message arrives.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.id, newestId]);

  // Older messages were added at the top: put the view back where it was.
  useLayoutEffect(() => {
    const el = log.current;
    if (el && fromBottom.current !== null) el.scrollTop = el.scrollHeight - fromBottom.current;
    fromBottom.current = null;
  }, [oldestId]);

  function showOlder() {
    const el = log.current;
    if (el) fromBottom.current = el.scrollHeight - el.scrollTop;
    void sel.loadOlder();
  }

  function startOffer() {
    if (open && open.actorId === data.viewerId) {
      toast.error("Your offer is still open. Withdraw it first to change it.");
    } else if (open) {
      setOfferForm({ relatedOfferId: open.id, heading: "Make a Counteroffer", initial: offerInitialFrom(open) });
    } else {
      setOfferForm({ relatedOfferId: null, heading: "Make an Offer", initial: newOfferInitial(chat) });
    }
  }

  async function answer(offer: ChatOffer, action: "accept" | "reject" | "withdraw") {
    if (answering) return;
    const k = `${offer.id}:${action}`;
    const key = answerKeys.current.get(k) ?? crypto.randomUUID();
    answerKeys.current.set(k, key);
    setAnswering(true);
    try {
      const res = await respondChatOffer(offer.id, action, key);
      if (res.ok) {
        answerKeys.current.delete(k);
        toast.success(action === "accept" ? "Offer accepted" : action === "reject" ? "Offer rejected" : "Offer withdrawn");
      } else {
        toast.error(res.error);
      }
      await refresh(); // also shows the latest state when the answer was refused as outdated
    } catch {
      toast.error(NETWORK_ERROR);
    }
    setAnswering(false);
  }

  // Runs one agreement or payment action; keys are kept per action so a retry is recorded once.
  async function agreementAction(run: () => Promise<{ ok: true; redirectUrl?: string } | { ok: false; error: string }>, done?: string) {
    if (answering) return;
    setAnswering(true);
    try {
      const res = await run();
      if (!res.ok) toast.error(res.error);
      else if (res.redirectUrl) {
        window.location.assign(res.redirectUrl); // to the payment page; keep the buttons disabled
        return;
      } else if (done) toast.success(done);
      await refresh();
    } catch {
      toast.error(NETWORK_ERROR);
    }
    setAnswering(false);
  }
  const payKey = (k: string) => {
    const key = answerKeys.current.get(k) ?? crypto.randomUUID();
    answerKeys.current.set(k, key);
    return key;
  };

  function offerMessage(offerId: string) {
    const o = byId.get(offerId);
    if (!o) return <p className="text-sm text-muted-foreground">Offer not available.</p>;
    if (!isProposal(o)) {
      const answered = o.relatedOfferId ? byId.get(o.relatedOfferId) : undefined;
      const answerView = (
        <OfferAnswerView
          answer={o}
          title={`${actorName(chat, o, data.viewerId)} ${ANSWER_VERB[o.action]} ${
            answered?.actorId === data.viewerId ? "your" : "the"
          } offer (revision ${o.revision})`}
        />
      );
      if (o.action !== "accept") return answerView;
      return (
        <div className="flex w-full flex-col gap-3">
          {answerView}
          <AgreementCard
            accept={o}
            agreement={latestAgreement(chat.agreements, o.id)}
            order={dealOrder(chat.dealOrders, chat.agreements, o.id)}
            viewerId={data.viewerId}
            viewerSide={chat.side}
            addresses={chat.addresses}
            busy={answering}
            onSetAddress={(addressId) => void agreementAction(() => updateAgreement(o.id, { addressId }), "Address saved")}
            onSetReturnClass={(returnClass) => void agreementAction(() => updateAgreement(o.id, { returnClass }), "Return class saved")}
            onConfirm={(id) => void agreementAction(() => confirmAgreement(id), "Confirmed")}
            onPay={(id, method: PaymentMethod) =>
              void agreementAction(() => startAgreementCheckout(id, { method, idempotencyKey: payKey(`pay:${id}`) }))
            }
            onPayBalance={(orderId, method: PaymentMethod) =>
              void agreementAction(() => startBalanceCheckout(orderId, { method, idempotencyKey: payKey(`balance:${orderId}`) }))
            }
            onRequestBalance={(orderId) => void agreementAction(() => requestBalance(orderId), "Reminder sent")}
          />
        </div>
      );
    }
    const isOpen = open?.id === o.id;
    const mine = o.actorId === data.viewerId;
    return (
      <OfferCardView
        offer={o}
        status={offerStatus(chat.offers, o, now)}
        title={offerTitle(chat, o, data.viewerId)}
        busy={answering}
        onAccept={isOpen && !mine ? () => void answer(o, "accept") : undefined}
        onReject={isOpen && !mine ? () => void answer(o, "reject") : undefined}
        onCounter={
          isOpen && !mine
            ? () => setOfferForm({ relatedOfferId: o.id, heading: "Make a Counteroffer", initial: offerInitialFrom(o) })
            : undefined
        }
        onWithdraw={isOpen && mine ? () => void answer(o, "withdraw") : undefined}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b p-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Back to chats"
          onClick={onBack}
          className={backClassName}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
        <Avatar name={chat.name} className="size-9 text-sm" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="truncate font-semibold">{chat.name}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {chat.subtitle || (chat.side === "buyer" ? "Supplier" : "Buyer")}
          </p>
        </div>
        {takesRfq(chat) && !sel.rfq && (
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Ask for a Quote"
            title="Ask for a Quote"
            onClick={() => sel.setRfq({ product: null })}
          >
            <FileTextIcon aria-hidden />
          </Button>
        )}
        {takesOffers(chat) && !offerForm && !sel.rfq && (
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Make an Offer"
            title="Make an Offer"
            onClick={startOffer}
          >
            <HandshakeIcon aria-hidden />
          </Button>
        )}
        {chat.href && (chat.kind === "rfq" || chat.side === "buyer") && (
          <Link
            href={chat.href}
            onClick={() => onClose?.()}
            className={cn(
              "inline-flex shrink-0 items-center rounded-md p-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50",
              linkClassName,
            )}
          >
            {/* Phones get an icon so the header still fits; the text stays as its accessible name. */}
            <InfoIcon aria-hidden className="size-5 sm:hidden" />
            <span className="sr-only sm:not-sr-only">{chat.kind === "rfq" ? "View Quote Request" : "View Supplier"}</span>
          </Link>
        )}
      </header>

      {sel.rfq && takesRfq(chat) ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <RfqMessageForm
            supplierId={chat.supplierId}
            supplierName={chat.name}
            product={sel.rfq.product}
            defaults={rfqDefaults}
            onCancel={() => sel.setRfq(null)}
            onSent={async (conversationId) => {
              sel.setRfq(null);
              await refresh();
              sel.sent(chat.id, conversationId);
            }}
          />
        </div>
      ) : offerForm && chat.conversationId ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <OfferForm
            conversationId={chat.conversationId}
            relatedOfferId={offerForm.relatedOfferId}
            heading={offerForm.heading}
            initial={offerForm.initial}
            minDownpaymentTotalCentavos={chat.minDownpaymentTotalCentavos}
            onCancel={() => setOfferForm(null)}
            onSent={async () => {
              setOfferForm(null);
              await refresh();
            }}
          />
        </div>
      ) : (
        <>
          <div
            ref={log}
            role="log"
            aria-live="polite"
            className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3"
          >
            {chat.hasOlder && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-center"
                disabled={sel.olderPending}
                onClick={showOlder}
              >
                {sel.olderPending ? "Loading…" : "Show Older Messages"}
              </Button>
            )}
            {chat.messages.length ? (
              chat.messages.flatMap((m, i) => {
                const mine = m.senderId === data.viewerId;
                const day = date(m.createdAt);
                const newDay = i === 0 || date(chat.messages[i - 1].createdAt) !== day;
                return [
                  newDay && (
                    <div
                      key={`day-${m.id}`}
                      className="self-center rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
                    >
                      {day}
                    </div>
                  ),
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col gap-1",
                      m.rfq || m.offerId ? "w-full max-w-sm" : "max-w-[85%]",
                      mine ? "ml-auto items-end" : "mr-auto items-start",
                    )}
                  >
                    {m.rfq ? (
                      <RfqCardView rfq={m.rfq} mine={mine} />
                    ) : m.offerId ? (
                      offerMessage(m.offerId)
                    ) : (
                      <p
                        className={cn(
                          "rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-line",
                          mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted",
                        )}
                      >
                        {m.body}
                      </p>
                    )}
                    <time dateTime={m.createdAt} className="text-xs text-muted-foreground">
                      {clock(m.createdAt)}
                      {mine && " · Sent"}
                    </time>
                  </div>,
                ];
              })
            ) : sel.loading ? (
              <p className="text-sm text-muted-foreground">Loading messages…</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {takesRfq(chat)
                  ? "No messages yet. Send a message, or use Ask for a Quote to send the supplier your requirements."
                  : "No messages in this conversation yet."}
              </p>
            )}
          </div>

          <div className="shrink-0 border-t p-3">
            <Composer
              key={chat.id}
              chat={chat}
              draft={sel.isDraft}
              refresh={refresh}
              onSent={(conversationId) => sel.sent(chat.id, conversationId)}
            />
          </div>
        </>
      )}
    </div>
  );
}

/** The latest RFQ in the chat, for the details panel. */
function ChatDetails({ chat, viewerId }: { chat: Chat; viewerId: string }) {
  const latest = chat.latestRfq;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-col items-center gap-2 text-center">
        <Avatar name={chat.name} className="size-16 text-xl" />
        <p className="font-semibold">{chat.name}</p>
        <p className="text-xs text-muted-foreground">{chat.side === "buyer" ? "Supplier" : "Buyer"}</p>
        {chat.href && (
          <Link href={chat.href} className="font-medium text-primary hover:underline">
            {chat.kind === "rfq" ? "View Quote Request" : chat.side === "buyer" ? "View Supplier" : ""}
          </Link>
        )}
      </div>
      <section className="flex flex-col gap-2 border-t pt-4">
        <h4 className="font-semibold">Request</h4>
        {chat.kind === "rfq" ? (
          <p className="text-muted-foreground">{chat.subtitle}</p>
        ) : latest ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Product</dt>
            <dd>{latest.productName}</dd>
            <dt className="text-muted-foreground">Quantity</dt>
            <dd>
              {qty(latest.quantity)} {unitWord(latest.quantity, latest.unit)}
            </dd>
            {latest.targetPriceCentavos !== null && (
              <>
                <dt className="text-muted-foreground">Target</dt>
                <dd>
                  {php(latest.targetPriceCentavos)} per {latest.unit}
                </dd>
                <dt className="text-muted-foreground">Target total</dt>
                <dd>{php(latest.targetPriceCentavos * latest.quantity)}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Deliver to</dt>
            <dd>
              {latest.city}, {latest.province}
            </dd>
          </dl>
        ) : (
          <p className="text-muted-foreground">
            {chat.side === "buyer" ? "You have not asked for a quote in this chat yet." : "The buyer has not asked for a quote in this chat yet."}
          </p>
        )}
      </section>
      {chat.offers.length > 0 && (
        <section className="flex flex-col gap-2 border-t pt-4">
          <h4 className="font-semibold">Negotiation history</h4>
          <ol className="flex flex-col gap-2">
            {chat.offers.map((o) => (
              <li key={o.id} className={cn("flex flex-col", o.action === "accept" && "font-semibold text-green-700")}>
                <span>
                  {actorName(chat, o, viewerId)} {PROPOSAL_VERB[o.action] ?? ANSWER_VERB[o.action]} · revision {o.revision}
                </span>
                <span className="text-muted-foreground">
                  {php(o.unitPriceCentavos)} × {qty(o.quantity)} {unitWord(o.quantity, o.unit)} · total {php(o.totalCentavos)}
                </span>
                <time dateTime={o.createdAt} className="text-xs text-muted-foreground">
                  {dateTime(o.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

type PanelProps = {
  data: ChatList;
  refresh: () => Promise<void>;
  target: OpenChatDetail | null;
  onTargetHandled?: () => void;
  seeAllHref?: string;
  onClose?: () => void;
  /** Loads the next page of older chats. */
  onMore?: () => Promise<void>;
  /** The side this inbox shows, if only one. */
  side?: ChatSummary["side"] | null;
};

const NO_DEFAULTS: RfqDefaults = { city: "", province: "" };

/** Single-pane chat list and conversation (the messages dropdown). Sends go through server actions only. */
export function ChatPanel({ data, refresh, target, onTargetHandled, seeAllHref, onClose, onMore, side }: PanelProps) {
  const sel = useChatSelection(data, refresh, target, onTargetHandled);
  const rows = useRef(new Map<string, HTMLButtonElement>());

  function back() {
    const id = sel.open?.id;
    sel.select(null);
    requestAnimationFrame(() => (id ? rows.current.get(id) : undefined)?.focus());
  }

  if (sel.open) {
    return (
      <ChatThreadPane
        data={data}
        chat={sel.open}
        sel={sel}
        refresh={refresh}
        rfqDefaults={NO_DEFAULTS}
        onBack={back}
        onClose={onClose}
      />
    );
  }
  return (
    <ChatListPane
      data={data}
      selectedId={null}
      onOpen={sel.select}
      rows={rows}
      onClose={onClose}
      seeAllHref={seeAllHref}
      hasMore={data.hasMore}
      onMore={onMore}
      side={side}
    />
  );
}

/**
 * Full-page Messenger: chat list, conversation and (on wide screens) details side by side; one pane at a
 * time on phones. Updates live through Realtime (RLS decides which rows arrive) and polls every 30 seconds
 * as a fallback while the tab is visible.
 */
export function ChatPage({
  initial,
  target: initialTarget = null,
  rfqDefaults = NO_DEFAULTS,
  side = null,
}: {
  initial: ChatList;
  /** The workspace this page is in: refreshes and older pages load only that side's chats. */
  side?: ChatSummary["side"] | null;
  target?: OpenChatDetail | null;
  rfqDefaults?: RfqDefaults;
}) {
  const [data, setData] = useState(initial);
  const [target, setTarget] = useState(initialTarget);
  const rows = useRef(new Map<string, HTMLButtonElement>());

  const refresh = useCallback(async () => {
    try {
      const next = await fetchChatInbox(null, side);
      if (next) setData((d) => refreshInbox(d, next));
    } catch {
      // Keep the list on screen; the next poll retries.
    }
  }, [side]);

  async function more() {
    const last = data.chats.at(-1);
    if (!last) return;
    try {
      const page = await fetchChatInbox(inboxCursor(last), side);
      if (page) setData((d) => appendInbox(d, page));
    } catch {
      // Keep the list on screen; the button stays so the reader can retry.
    }
  }

  // The query stays in the address bar: rewriting it makes the App Router re-render the page from the server.
  const handled = useCallback(() => setTarget(null), []);

  const sel = useChatSelection(data, refresh, target, handled);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  // A new message in any chat the viewer can see triggers one refresh (bursts are coalesced).
  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const nudge = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 300);
    };
    const channel = supabase
      .channel("messenger")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, nudge)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "rfq_messages" }, nudge)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "deal_agreements" }, nudge)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "deal_agreement_confirmations" }, nudge)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  const open = sel.open;
  return (
    <div className="mx-auto flex h-[calc(100dvh-11rem)] min-h-[32rem] w-full max-w-6xl overflow-hidden rounded-xl border bg-card">
      <aside className={cn("min-h-0 w-full flex-col md:flex md:w-80 md:shrink-0 md:border-r", open ? "hidden" : "flex")}>
        <ChatListPane
          data={data}
          selectedId={open?.id ?? null}
          onOpen={sel.select}
          rows={rows}
          hasMore={data.hasMore}
          onMore={more}
          side={side}
        />
      </aside>
      <section className={cn("min-h-0 min-w-0 flex-1 flex-col md:flex", open ? "flex" : "hidden")}>
        {open ? (
          <ChatThreadPane
            data={data}
            chat={open}
            sel={sel}
            refresh={refresh}
            rfqDefaults={rfqDefaults}
            onBack={() => {
              const id = open.id;
              sel.select(null);
              requestAnimationFrame(() => rows.current.get(id)?.focus());
            }}
            backClassName="md:hidden"
            linkClassName="xl:hidden"
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm text-muted-foreground">
            <MessageSquareIcon aria-hidden className="size-10" />
            <p>Pick a chat to read it.</p>
          </div>
        )}
      </section>
      {open && (
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l p-4 xl:block">
          <ChatDetails chat={open} viewerId={data.viewerId} />
        </aside>
      )}
    </div>
  );
}
