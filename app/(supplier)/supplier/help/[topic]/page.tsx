import { notFound } from "next/navigation";
import Contact from "@/app/(public)/contact/page";
import Privacy from "@/app/(public)/privacy/page";
import Returns from "@/app/(public)/returns/page";
import Terms from "@/app/(public)/terms/page";

export const metadata = { title: "Seller help" };

export default async function HelpTopic({ params }: { params: Promise<{ topic: string }> }) {
  switch ((await params).topic) {
    case "privacy": return <Privacy />;
    case "terms": return <Terms />;
    case "contact": return <Contact />;
    case "returns": return <Returns />;
    default: notFound();
  }
}
