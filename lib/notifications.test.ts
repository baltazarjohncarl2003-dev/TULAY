import { describe, expect, it } from "vitest";
import { chatIdOfLink, notificationSide } from "./notifications";

describe("notificationSide", () => {
  it("follows the workspace in the link", () => {
    expect(notificationSide("/buyer/orders/1", {})).toBe("buyer");
    expect(notificationSide("/buyer", {})).toBe("buyer");
    expect(notificationSide("/supplier/payouts?x=1", {})).toBe("supplier");
  });
  it("does not mistake public pages for a workspace", () => {
    expect(notificationSide("/suppliers/abc", {})).toBe("both");
    expect(notificationSide("/buyers", {})).toBe("both");
    expect(notificationSide("/admin/payments", {})).toBe("both");
    expect(notificationSide("", {})).toBe("both");
  });
  it("puts a chat link on the viewer's side of that chat", () => {
    expect(notificationSide("/messages?c=c1", { c1: "supplier" })).toBe("supplier");
    expect(notificationSide("/messages?c=c1", { c1: "buyer" })).toBe("buyer");
    expect(notificationSide("/buyer/messages?c=c1", { c1: "supplier" })).toBe("supplier");
    expect(notificationSide("/messages?c=r1%3As1", { "r1:s1": "supplier" })).toBe("supplier");
  });
  it("falls back when the chat is unknown", () => {
    expect(notificationSide("/messages?c=c2", { c1: "buyer" })).toBe("both");
    expect(notificationSide("/supplier/messages?c=c2", {})).toBe("supplier");
    expect(notificationSide("/messages", {})).toBe("both");
  });
});

describe("chatIdOfLink", () => {
  it("reads the chat id only from messages links", () => {
    expect(chatIdOfLink("/messages?x=1&c=c1#top")).toBe("c1");
    expect(chatIdOfLink("/supplier/messages?c=c1")).toBe("c1");
    expect(chatIdOfLink("/buyer/orders?c=c1")).toBeNull();
    expect(chatIdOfLink("/messages?supplier=s1")).toBeNull();
  });
});
