import { WorkspaceMessages } from "@/components/workspace-messages";

export const metadata = { title: "Messages" };

type Search = Record<string, string | string[] | undefined>;

export default function Page({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <>
      {/* Visually hidden: the chat layout fills the viewport, so a visible page header would push it off screen. */}
      <h1 className="sr-only">Messages</h1>
      <WorkspaceMessages side="buyer" searchParams={searchParams} />
    </>
  );
}
