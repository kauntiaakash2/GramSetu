// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorKey, form, gross, scaled, scopeKey, useCommand } from "./data";
import { formatAggregate, formatINR } from "../../locales";
import * as api from "../../api";
import * as auth from "../../auth/session";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const scope = {
  user: "test-subject",
  member: { role: "buyer" as const, org_id: "test-organization" },
};
it("converts exact displayed quantities and previews one rounded gross", () => {
  expect(scaled("500", 3)).toBe(500000);
  expect(scaled("0.001", 3)).toBe(1);
  expect(scaled("20", 2)).toBe(2000);
  expect(gross(500000, 2000)).toBe(1000000);
  expect(gross(25, 20)).toBe(1);
  expect(formatINR(1000000)).toContain("10,000.00");
  expect(formatAggregate("999999999999999999", "INR")).toMatch(/99,999\.99$/);
  expect(formatAggregate("500001", "kg")).toBe("500.001");
});
it("rejects excess precision, nonpositive amounts and impossible deadlines", () => {
  const valid = {
    qty: "500",
    price: "20",
    product_id: crypto.randomUUID(),
    fpo_id: crypto.randomUUID(),
    grade: "A",
    delivery_due: "2099-01-01",
    payment_due: "2099-01-02",
    destination: "Synthetic dock",
  };
  expect(form.safeParse(valid).success).toBe(true);
  for (const change of [
    { qty: "0.0001" },
    { price: "0" },
    { price: "2e3" },
    { payment_due: "2098-01-01" },
    { delivery_due: "bad" },
  ])
    expect(form.safeParse({ ...valid, ...change }).success).toBe(false);
});
it("keeps an idempotency key on retry and invalidates the verified organization on success and conflict", async () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  vi.spyOn(auth, "useSession").mockReturnValue({
    token: "synthetic",
    ready: true,
    expired: false,
    restoreFailed: false,
    restore: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    expire: vi.fn(),
  });
  const send = vi
    .spyOn(api, "request")
    .mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce(new api.ApiError(409));
  const hook = renderHook(() => useCommand(scope), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const intent = { path: "/orders", body: { qty: 1 } };
  await act(async () => {
    await expect(hook.result.current.mutateAsync(intent)).rejects.toThrow();
    await hook.result.current.mutateAsync(intent);
    await expect(hook.result.current.mutateAsync(intent)).rejects.toThrow();
  });
  expect(send.mock.calls[0][5]?.["Idempotency-Key"]).toBe(
    send.mock.calls[1][5]?.["Idempotency-Key"],
  );
  expect(invalidate).toHaveBeenCalledTimes(2);
  expect(invalidate).toHaveBeenCalledWith({ queryKey: scopeKey(scope) });
  expect(errorKey(new api.ApiError(409))).toBe("procurement:conflict");
});
