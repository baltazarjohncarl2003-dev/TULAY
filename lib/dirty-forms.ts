/**
 * Which forms on the page hold unsaved edits, so leaving the workspace can ask first. Browser-only.
 *
 * Two signals, because neither alone is enough: edits seen by the `input`/`change` listeners (React-controlled
 * fields, whose value attribute React keeps in step with what was typed), and, at the moment of asking, text
 * fields and checkboxes whose value differs from the one the page loaded with (catches typing before the listeners
 * started).
 * shortcut: a submit that client validation rejects still clears the form, and fields outside a <form> or in a
 * portalled dialog are not watched; upgrade if a real form loses work that way.
 * Only forms in the page's main area (`#main`) count; search and filter forms (`role="search"`) and forms marked
 * `data-no-dirty` never do. Submitting a form clears it; a form that left the page no longer counts.
 */
const dirty = new Set<HTMLFormElement>();

function counts(form: HTMLFormElement | null): form is HTMLFormElement {
  return !!form && !!form.closest("#main") && !form.matches('[role="search"], [data-no-dirty]');
}

function onEdit(e: Event) {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const form = (t as HTMLInputElement).form ?? t.closest("form");
  if (counts(form)) dirty.add(form);
}

function onSubmit(e: Event) {
  if (e.target instanceof HTMLFormElement) dirty.delete(e.target);
}

/** Starts tracking; returns the stop function. */
export function trackDirtyForms(): () => void {
  document.addEventListener("input", onEdit, true);
  document.addEventListener("change", onEdit, true);
  document.addEventListener("submit", onSubmit, true);
  return () => {
    document.removeEventListener("input", onEdit, true);
    document.removeEventListener("change", onEdit, true);
    document.removeEventListener("submit", onSubmit, true);
  };
}

export function clearDirtyForms() {
  dirty.clear();
}

function changedFromLoad(form: HTMLFormElement): boolean {
  for (const el of Array.from(form.elements)) {
    if (el instanceof HTMLInputElement) {
      if (el.type === "checkbox" || el.type === "radio" ? el.checked !== el.defaultChecked : el.type !== "file" && el.type !== "hidden" && el.value !== el.defaultValue) {
        return true;
      }
    } else if (el instanceof HTMLTextAreaElement) {
      if (el.value !== el.defaultValue) return true;
    }
    // Selects are left to the listeners: a React-controlled select mounted on client navigation has no
    // defaultSelected option, so comparing with the load-time choice would report edits nobody made.
  }
  return false;
}

/** True while an edited, unsubmitted form is still on the page. */
export function hasDirtyForm(): boolean {
  for (const form of dirty) if (!form.isConnected) dirty.delete(form);
  if (dirty.size > 0) return true;
  return Array.from(document.querySelectorAll<HTMLFormElement>("#main form")).some((f) => counts(f) && changedFromLoad(f));
}
