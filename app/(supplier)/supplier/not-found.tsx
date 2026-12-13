import Link from "next/link";

export default function Unavailable() {
  return (
    <section className="rounded-lg border bg-card p-6">
      <h1 className="text-title">This item is unavailable</h1>
      <p className="my-4">It may have been removed or you may not have access in this workspace.</p>
      <Link className="font-medium text-primary underline" href="/supplier">Return to seller overview</Link>
    </section>
  );
}
