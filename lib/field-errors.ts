/** Messages per top-level field, like z.flattenError(error).fieldErrors, without loading zod at runtime. */
export function fieldErrorsOf(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const out: Record<string, string[] | undefined> = {};
  for (const i of issues) if (i.path.length > 0) (out[String(i.path[0])] ??= []).push(i.message);
  return out;
}
