import { describe, expect, it } from "vitest";
import { groupByStatus, LISTING_STATUS_LABEL } from "./listing-history";

describe("groupByStatus", () => {
  it("returns every tab in order with counts, keeps row order and drops unknown statuses", () => {
    const rows = [
      { id: "a", status: "archived" },
      { id: "b", status: "approved" },
      { id: "c", status: "approved" },
      { id: "d", status: "mystery" },
      { id: "e", status: "draft" },
    ];
    const groups = groupByStatus(rows);
    expect(groups.map((g) => g.status)).toEqual(["approved", "pending", "rejected", "draft", "archived"]);
    expect(groups.map((g) => g.label)).toEqual(["Live", "In Review", "Not Approved", "Drafts", "Archived"]);
    expect(groups.map((g) => g.count)).toEqual([2, 0, 0, 1, 1]);
    expect(groups[0].rows.map((r) => r.id)).toEqual(["b", "c"]);
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(4);
  });

  it("labels statuses in sentence case", () => {
    expect(LISTING_STATUS_LABEL.approved).toBe("Live");
    expect(LISTING_STATUS_LABEL.pending).toBe("In review");
  });
});
