import { expect, it } from "vitest";
import { profile } from "./api";
const id = "ee90fd4a-1ea1-48cb-89fb-f76216504f6f";
it("accepts scoped memberships", () =>
  expect(
    profile.safeParse({
      user_id: id,
      locale: "en",
      memberships: [{ org_id: id, role: "buyer" }],
    }).success,
  ).toBe(true));
it("rejects undeclared roles", () =>
  expect(
    profile.safeParse({
      user_id: id,
      locale: "en",
      memberships: [{ org_id: id, role: "owner" }],
    }).success,
  ).toBe(false));
