import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// /auth/confirm signs the visitor in from a one-time token, so only this site's own button page may post to it.
const verifyOtp = vi.fn(async () => ({ data: { user: null }, error: { message: "expired" } }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { verifyOtp } }) }));
vi.mock("@/lib/auth", () => ({ landingAfterSignIn: vi.fn() }));
vi.mock("@/lib/reset-proof", () => ({ signResetProof: vi.fn() }));

const { POST } = await import("./route");

function post(headers: Record<string, string>) {
  const body = new URLSearchParams({ token_hash: "abc", type: "email" });
  return new NextRequest("http://localhost:3000/auth/confirm", {
    method: "POST",
    headers: { host: "localhost:3000", "content-type": "application/x-www-form-urlencoded", ...headers },
    body,
  });
}

describe("POST /auth/confirm", () => {
  beforeEach(() => verifyOtp.mockClear());

  it("refuses a post from another site", async () => {
    const res = await POST(post({ origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("refuses a post with no Origin header", async () => {
    expect((await POST(post({}))).status).toBe(403);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("accepts this site's own button (same host, also behind a proxy)", async () => {
    expect((await POST(post({ origin: "http://localhost:3000" }))).status).toBe(303);
    expect((await POST(post({ origin: "https://buyson.example", "x-forwarded-host": "buyson.example" }))).status).toBe(303);
    expect(verifyOtp).toHaveBeenCalledTimes(2);
  });
});
