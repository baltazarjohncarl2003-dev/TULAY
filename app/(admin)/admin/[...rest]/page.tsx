import { notFound } from "next/navigation";

// Any unknown address inside this workspace shows the workspace's own not-found page, inside its frame.
export default function UnknownPage() {
  notFound();
}
