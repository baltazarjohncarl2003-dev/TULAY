import { createCn } from "cn/config";
import { describe, expect, it } from "vitest";
import cnConfig from "@/cn.config.mjs";
import { cn } from "@/lib/utils";

// The compiled tables must merge exactly like the full runtime config they replace.
const full = createCn(cnConfig);
const CASES = [
  "text-body text-muted-foreground",
  "text-sm text-title",
  "text-title text-sm",
  "text-micro leading-4 text-primary-foreground",
  "px-2 py-1 px-4",
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-base md:text-sm h-10",
  "flex flex-col gap-1.5 grid gap-3",
  "opacity-70 hover:opacity-100 opacity-50",
  "relative [&_svg:not([class*='size-'])]:size-6 size-4",
  "bg-primary text-primary-foreground bg-destructive",
];

describe("cn", () => {
  it("keeps type-scale sizes next to text colors", () => {
    expect(cn("text-title text-primary")).toBe("text-title text-primary");
    expect(cn("text-sm", "text-card-title")).toBe("text-card-title");
  });
});

describe("cn (compiled tables)", () => {
  it.each(CASES)("merges %s like the full config", (c) => {
    expect(cn(c)).toBe(full(c));
  });
});
