import type { RfqStatus } from "@/lib/types";

/** Quote request status in buyer words (docs/ui-audit/terminology.md). Use with `<StatusPill status label>`. */
export const RFQ_STATUS_LABEL: Record<RfqStatus, string> = {
  draft: "Draft",
  under_review: "Being checked", // a moment: the automatic check runs right after submit
  needs_information: "Needs changes", // the automatic check flagged it; the buyer edits and resends
  matching: "Finding suppliers",
  invited: "Finding suppliers",
  quoting: "Quotes coming in",
  supplier_selected: "Supplier selected",
  cancelled: "Cancelled",
};
