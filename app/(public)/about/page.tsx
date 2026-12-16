import Link from "next/link";
import { PageHeader } from "@/components/common";
import { buttonVariants } from "@/components/ui/button";
import { CATEGORIES } from "@/lib/categories";

export const metadata = { title: "About Us" };

const TOP_CATEGORIES = CATEGORIES.filter((c) => c.parentSlug === null);

const HOW_IT_WORKS = [
  "Suppliers sell.",
  "BUYSON connects them with buyers.",
  "Lalamove delivers.",
  "PayMongo processes payments.",
  "BUYSON never holds buyer money.",
];

const CARD = "flex flex-col gap-3 rounded-lg border bg-card p-6";

export default function AboutPage() {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6">
      <PageHeader
        eyebrow="About BUYSON · Philippine B2B marketplace"
        title="About BUYSON"
        description="BUYSON is a Philippine B2B marketplace connecting buyers with suppliers, manufacturers, wholesalers, distributors and service providers."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="about-categories-title" className={CARD}>
          <h2 id="about-categories-title" className="text-heading">
            What You Can Buy
          </h2>
          <p className="text-sm text-muted-foreground">
            Raw materials, finished goods and made-to-order items for every kind of business.
          </p>
          <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {TOP_CATEGORIES.map((c) => (
              <li key={c.slug} className="rounded-md border bg-background px-3 py-2">
                {c.name}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="about-how-title" className={CARD}>
          <h2 id="about-how-title" className="text-heading">
            How It Works
          </h2>
          <ul className="flex flex-col gap-2 text-sm">
            {HOW_IT_WORKS.map((line) => (
              <li key={line} className="rounded-md border bg-background px-3 py-2">
                {line}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/marketplace" className={buttonVariants()}>
          Browse Products
        </Link>
        <Link href="/sell" className={buttonVariants({ variant: "outline" })}>
          Sell on BUYSON
        </Link>
        <Link href="/contact" className={buttonVariants({ variant: "outline" })}>
          Contact Us
        </Link>
      </div>
    </main>
  );
}
