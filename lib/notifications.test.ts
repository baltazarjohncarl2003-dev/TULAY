import { describe, expect, it } from "vitest";
import { chatIdOfLink, notificationSide, workspaceNotice } from "./notifications";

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

describe("workspaceNotice", () => {
  it("canonicalizes resolved chats and withholds unresolved activity", () => {
    expect(workspaceNotice("/buyer/messages?c=r:s", "supplier", { "r:s": "supplier" })).toBe("/supplier/messages?c=r%3As");
    expect(workspaceNotice("/messages?c=id", "buyer", { id: "supplier" })).toBeNull();
    expect(workspaceNotice("/messages?c=unknown", "supplier", {})).toBeNull();
  });
  it("rejects off-site and wrong-workspace links after normalization", () => {
    for (const path of ["/buyer/cart", "/suppliers", "/supplier/../buyer/orders", "//elsewhere.test", "/admin"]) {
      expect(workspaceNotice(path, "supplier", {})).toBeNull();
    }
    expect(workspaceNotice("/supplier/orders?id=2", "supplier", {})).toBe("/supplier/orders?id=2");
  });
});
