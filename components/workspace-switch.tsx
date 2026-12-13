"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { fieldValue as value } from "@/lib/form-snapshot";
import { switchTarget } from "@/lib/workspaces";
import type { Side } from "@/lib/notifications";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// These forms use native defaultValue. A user can already have edited (or restored)
// a field before hydration attaches the document's focus and input listeners.
function changedFromDefaults() {
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    "#main form[data-track-defaults] :is(input,textarea)[name]:not([readonly]):not([type=hidden])",
  );
  return Array.from(fields).some(el => !el.closest("[hidden], [inert]") && el.value !== el.defaultValue);
}

/** Record the value before editing. React may update defaultValue for a controlled input. */
export function WorkspaceSwitch({ side, hasStore }: { side: Side; hasStore: boolean }) {
  const { href, label } = switchTarget(side, hasStore);
  const [confirm, setConfirm] = useState(false);
  const edited = useRef(new Map<Field, string>());

  useEffect(() => {
    const fields = edited.current;
    function capture(event: Event) {
      const el = event.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
      if (!el.closest("#main, [role=dialog]") || el.closest('[role="search"],[data-filter],[data-unsaved],[data-track-defaults]') || el.type === "search") return;
      if (!fields.has(el)) fields.set(el, event.type === "focusin" || event.type === "beforeinput" ? value(el) : "");
    }
    function saved(event: Event) {
      if (!(event instanceof CustomEvent) || !(event.detail instanceof Map)) return;
      for (const [field, savedValue] of event.detail) {
        if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.closest("form[data-track-defaults]")) {
          field.defaultValue = savedValue;
        }
        if (fields.has(field)) fields.set(field, savedValue);
      }
    }
    const events = ["focusin", "beforeinput", "change", "input"];
    events.forEach(name => document.addEventListener(name, capture, true));
    document.addEventListener("buyson:saved", saved);
    return () => {
      events.forEach(name => document.removeEventListener(name, capture, true));
      document.removeEventListener("buyson:saved", saved);
      fields.clear();
    };
  }, []);

  return (
    <>
      {/* A document navigation discards the old router cache and shuts down subscriptions. */}
      <a data-workspace-switch href={href} onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (changedFromDefaults() || document.querySelector('#main [data-unsaved="true"]') ||
          Array.from(edited.current).some(([el, previous]) => el.isConnected && !el.closest("[hidden], [inert], [data-unsaved]") && value(el) !== previous)) {
          event.preventDefault();
          setConfirm(true);
        }
      }} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-1 text-meta font-semibold text-primary hover:bg-accent sm:px-3 sm:text-sm">
        <ArrowLeftRight aria-hidden className="hidden size-4 sm:block" />{label}
      </a>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogDescription>{label} and lose your changes on this page, or stay to finish editing.</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Stay</Button>
            <Button variant="destructive" onClick={() => window.location.assign(href)}>Discard changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
