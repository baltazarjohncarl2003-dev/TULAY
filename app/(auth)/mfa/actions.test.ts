import { beforeEach, describe, expect, it, vi } from "vitest";

// D1 (audit 2026-12-01): any account may set up an authenticator, but an admin without a verified one may not:
// that would let a password alone enrol the attacker's authenticator (trust-on-first-use).
const FACTOR = "11111111-1111-4111-8111-111111111111";
let user: { role: string } | null = null;
let verified: { id: string }[] = [];
const enroll = vi.fn(async () => ({ data: { id: FACTOR, totp: { qr_code: "qr", secret: "s" } }, error: null }));
const challengeAndVerify = vi.fn(async () => ({ error: null }));
const redirect = vi.fn((to: string) => {
  throw new Error(`redirect ${to}`);
});

vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
vi.mock("@/lib/auth", () => ({ getSessionUser: async () => user, lastHomeFor: async (role: string) => `/${role}` }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      mfa: {
        listFactors: async () => ({ data: { totp: verified, all: verified.map((f) => ({ ...f, factor_type: "totp", status: "verified" })) } }),
        enroll,
        unenroll: vi.fn(),
        challengeAndVerify,
      },
    },
  }),
}));

const { enrollTotp, verifyTotp } = await import("./actions");

describe("MFA actions", () => {
  beforeEach(() => {
    user = null;
    verified = [];
    enroll.mockClear();
    challengeAndVerify.mockClear();
    redirect.mockClear();
  });

  it("lets a buyer set up an authenticator (before being made an admin)", async () => {
    user = { role: "buyer" };
    expect((await enrollTotp()).ok).toBe(true);
    expect(enroll).toHaveBeenCalled();
  });

  it("refuses enrolment for an admin with no verified authenticator", async () => {
    user = { role: "admin" };
    expect((await enrollTotp()).ok).toBe(false);
    expect(enroll).not.toHaveBeenCalled();
  });

  it("refuses a second authenticator once one is verified", async () => {
    user = { role: "admin" };
    verified = [{ id: FACTOR }];
    expect((await enrollTotp()).ok).toBe(false);
    expect(enroll).not.toHaveBeenCalled();
  });

  it("an admin can only verify with an already verified factor", async () => {
    user = { role: "admin" };
    expect((await verifyTotp({ factorId: FACTOR, code: "123456" })).ok).toBe(false);
    expect(challengeAndVerify).not.toHaveBeenCalled();

    verified = [{ id: FACTOR }];
    await expect(verifyTotp({ factorId: FACTOR, code: "123456" })).rejects.toThrow("redirect /admin");
  });

  it("a buyer finishing enrolment goes back to their home", async () => {
    user = { role: "buyer" };
    await expect(verifyTotp({ factorId: FACTOR, code: "123456" })).rejects.toThrow("redirect /buyer");
    expect(challengeAndVerify).toHaveBeenCalled();
  });

  it("signed-out visitors cannot enrol", async () => {
    expect((await enrollTotp()).ok).toBe(false);
  });
});
