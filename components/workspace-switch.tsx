"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeftRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { clearDirtyForms, hasDirtyForm, trackDirtyForms } from "@/lib/dirty-forms";
import { cn } from "@/lib/utils";

const SWITCH_EVENT = "buyson:workspace-switch";
type SwitchDetail = { href: string; label: string };

/**
 * Click handler for any control that leaves this workspace. With unsaved edits on the page it stops the
 * navigation and asks first (SwitchGuard shows the dialog); otherwise the link proceeds.
 */
export function guardSwitch(
  e: { preventDefault(): void; metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; button?: number },
  href: string,
  label: string,
) {
  // A new tab or window leaves this page as it is.
  if (e.metaKey || e.ctrlKey || e.shiftKey || (e.button ?? 0) !== 0 || !hasDirtyForm()) return;
  e.preventDefault();
  window.dispatchEvent(new CustomEvent<SwitchDetail>(SWITCH_EVENT, { detail: { href, label } }));
}

/**
 * Mount once per shell, outside Suspense, so edit tracking starts as soon as the frame hydrates. Forms that leave
 * the page stop counting on their own, so no reset on navigation is needed.
 */
export function SwitchGuard() {
  const router = useRouter();
  const [pending, setPending] = useState<SwitchDetail | null>(null);

  useEffect(() => trackDirtyForms(), []);
  useEffect(() => {
    const onSwitch = (e: Event) => setPending((e as CustomEvent<SwitchDetail>).detail);
    window.addEventListener(SWITCH_EVENT, onSwitch);
    return () => window.removeEventListener(SWITCH_EVENT, onSwitch);
  }, []);

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
      {/* The menu item that opened this is gone by the time it closes: return focus to the account menu button. */}
      <DialogContent finalFocus={() => document.querySelector<HTMLElement>("[data-account-menu-trigger]") ?? true}>
        <DialogHeader>
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>
            You have unsaved changes on this page. {pending?.label} leaves this page, and your changes will be lost.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setPending(null)}>
            Stay
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              if (!pending) return;
              clearDirtyForms();
              router.push(pending.href);
              setPending(null);
            }}
          >
            Discard Changes and Switch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The labelled switch pill in the top bar (wide screens; phones use the account menu). */
export function WorkspaceSwitchLink({ href, label, className }: { href: string; label: string; className?: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      data-workspace-switch
      onClick={(e) => guardSwitch(e, href, label)}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-primary bg-background px-3 text-sm font-semibold whitespace-nowrap text-primary transition-colors hover:bg-primary/10",
        className,
      )}
    >
      <ArrowLeftRightIcon aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}
