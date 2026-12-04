import { WorkspaceMessages } from "@/components/workspace-messages";

export const metadata = { title: "Messages" };

type Search = Record<string, string | string[] | undefined>;

export default function Page({ searchParams }: { searchParams: Promise<Search> }) {
  return <WorkspaceMessages side="supplier" searchParams={searchParams} />;
}
