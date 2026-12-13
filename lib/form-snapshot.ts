type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function fieldValue(field: Field) {
  if (field instanceof HTMLInputElement && ["checkbox", "radio"].includes(field.type)) return String(field.checked);
  return field.value;
}

/** Snapshot at submission. A later edit made before the response must remain dirty. */
export function rememberSubmission(root: HTMLElement | null) {
  const snapshot = new Map<Field, string>();
  root?.querySelectorAll<Field>("input,select,textarea").forEach(field => snapshot.set(field, fieldValue(field)));
  return () => root?.dispatchEvent(new CustomEvent("buyson:saved", { bubbles: true, detail: snapshot }));
}
