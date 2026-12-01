import { beforeEach, describe, expect, it, vi } from "vitest";

// getSessionUser reads the profile with the session token's unverified user id, in parallel with getClaims.
// These pin the safety rules: the row counts only when getClaims verifies the same user.

const state = vi.hoisted(() => ({
  tokenSub: "u1" as string | null,
  claimsSub: "u1" as string | null,
  profile: null as Record<string, unknown> | null,
  supplier: null as Record<string, unknown> | null,
  queriedId: "",
}));

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getSession: async () => ({
        data: {
          session: state.tokenSub === null ? null : { access_token: `h.${Buffer.from(JSON.stringify({ sub: state.tokenSub })).toString("base64url")}.s` },
        },
      }),
      getClaims: async () => ({ data: state.claimsSub ? { claims: { sub: state.claimsSub, aal: "aal1" } } : null }),
    },
    // The supplier comes from my_supplier() (owner_id is not readable, audit 2026-12-01).
    rpc: (fn: string) => ({ maybeSingle: async () => ({ data: fn === "my_supplier" ? state.supplier : null }) }),
    from: () => ({
      select: () => ({
        eq: (_col: string, id: string) => {
          state.queriedId = id;
          return { maybeSingle: async () => ({ data: state.profile }) };
        },
      }),
    }),
  }),
}));

const { getSessionUser } = await import("@/lib/auth");

const profile = (over: Record<string, unknown> = {}) => ({
  id: "u1", email: "a@b.test", role: "buyer", status: "active", full_name: "Ana", avatar_path: null, business_name: null,
  admin_roles: [], ...over,
});

beforeEach(() => {
  state.tokenSub = "u1";
  state.claimsSub = "u1";
  state.profile = profile();
  state.supplier = { id: "s1", status: "verified", business_name: "Ana Prints" };
  state.queriedId = "";
});

// getSessionUser is wrapped in React cache(); outside a request every call runs afresh.
describe("getSessionUser", () => {
  it("returns the profile, supplier record and no sub-roles for a verified user", async () => {
    const u = await getSessionUser();
    expect(state.queriedId).toBe("u1");
    expect(u).toMatchObject({ id: "u1", fullName: "Ana", businessName: "", subRoles: [], supplier: { id: "s1", businessName: "Ana Prints" } });
  });

  it("is null when getClaims does not verify the token's user", async () => {
    state.claimsSub = null;
    expect(await getSessionUser()).toBeNull();
    state.claimsSub = "someone-else";
    expect(await getSessionUser()).toBeNull();
  });

  it("is null without a session", async () => {
    state.tokenSub = null;
    expect(await getSessionUser()).toBeNull();
  });

  it("gives sub-roles to admins only", async () => {
    state.profile = profile({ admin_roles: [{ sub_role: "finance" }] });
    expect((await getSessionUser())?.subRoles).toEqual([]);
    state.profile = profile({ role: "admin", admin_roles: [{ sub_role: "finance" }] });
    expect((await getSessionUser())?.subRoles).toEqual(["finance"]);
  });
});
