import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, request } from "../../api";
import { useSession, type Member } from "../../auth/session";
export type Scope = { user: string; member: Member };
export const status = z.enum([
  "REQUESTED",
  "CONFIRMED",
  "ALLOCATED",
  "CANCELLED",
]);
export const order = z.object({
  id: z.uuid(),
  reference: z.string(),
  buyer_org_id: z.uuid(),
  fpo_id: z.uuid(),
  product_id: z.uuid(),
  commodity: z.string(),
  grade: z.string(),
  requested_g: z.number().int(),
  price_paise_per_kg: z.number().int(),
  gross_paise: z.number().int(),
  currency: z.literal("INR"),
  delivery_due: z.string(),
  payment_due: z.string(),
  destination: z.string(),
  payment_terms: z.literal("BY_DUE_DATE"),
  status,
  version: z.number(),
  terms_version: z.number(),
  reason: z.string().nullable(),
});
export const catalogue = z.array(
  z.object({
    id: z.uuid(),
    name: z.string(),
    name_hi: z.string(),
    grades: z.array(z.string()),
    unit: z.literal("kg"),
  }),
);
export const suppliers = z.array(z.object({ id: z.uuid(), name: z.string() }));
export const pageSchema = z.object({
  items: z.array(order),
  total: z.number().int(),
});
export const totals = z.array(
  z.object({
    status,
    count: z.number(),
    requested_g: z.string(),
    gross_paise: z.string(),
  }),
);
export const events = z.array(
  z.object({
    action: z.enum([
      "submitted",
      "confirmed",
      "declined",
      "cancelled",
      "availability",
      "commitments",
      "estimate",
    ]),
    reason: z.string(),
    org_id: z.uuid(),
    created_at: z.string(),
  }),
);
export const scopeKey = ({ member, user }: Scope) => [
  "procurement",
  user,
  member.org_id,
];
export function useRead<T>(scope: Scope, path: string, schema: z.ZodType<T>) {
  const { token, expire } = useSession();
  const q = useQuery({
    queryKey: [...scopeKey(scope), path],
    queryFn: ({ signal }) =>
      request(path, schema, token, undefined, signal, {
        "X-Organization-ID": scope.member.org_id,
      }),
  });
  useEffect(() => {
    if (q.error instanceof ApiError && q.error.status === 401) expire();
  }, [q.error, expire]);
  return q;
}
export const useCommand = (scope: Scope) => useWrite(scope, order);
export function useWrite<T>(scope: Scope, schema: z.ZodType<T>) {
  const { token, expire } = useSession(),
    cache = useQueryClient(),
    last = useRef({ intent: "", key: "" });
  return useMutation({
    retry: false,
    networkMode: "always",
    mutationFn: async ({
      path,
      body,
      method,
    }: {
      path: string;
      body: Record<string, unknown>;
      method?: "PUT" | "POST";
    }) => {
      const intent = JSON.stringify([scopeKey(scope), path, body]);
      if (intent !== last.current.intent)
        last.current = { intent, key: crypto.randomUUID() };
      return request(
        path,
        schema,
        token,
        body,
        undefined,
        {
          "X-Organization-ID": scope.member.org_id,
          "Idempotency-Key": last.current.key,
        },
        method,
      );
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: scopeKey(scope) });
      last.current = { intent: "", key: "" };
    },
    onError: async (e) => {
      if (e instanceof ApiError && e.status === 401) expire();
      if (e instanceof ApiError && e.status === 409)
        await cache.invalidateQueries({ queryKey: scopeKey(scope) });
    },
  });
}
export function scaled(value: string, digits: number) {
  const match = /^(\d{1,10})(?:\.(\d+))?$/.exec(value);
  if (!match || (match[2]?.length ?? 0) > digits) return 0;
  return (
    Number(match[1]) * 10 ** digits +
    Number((match[2] ?? "").padEnd(digits, "0"))
  );
}
export const gross = (g: number, p: number) =>
  Number((BigInt(g) * BigInt(p) + 500n) / 1000n);
export const form = z
  .object({
    product_id: z.uuid(),
    fpo_id: z.uuid(),
    grade: z.string().min(1),
    qty: z.string().refine((v) => scaled(v, 3) > 0 && scaled(v, 3) <= 1e9),
    price: z.string().refine((v) => scaled(v, 2) > 0 && scaled(v, 2) <= 1e8),
    delivery_due: z.iso.date(),
    payment_due: z.iso.date(),
    destination: z.string().trim().min(1).max(200),
  })
  .refine((v) => v.payment_due >= v.delivery_due, { path: ["payment_due"] })
  .refine(
    (v) =>
      v.delivery_due >
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    { path: ["delivery_due"] },
  );
export function errorKey(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 429) return "procurement:throttle";
    if (e.status === 409) return "procurement:conflict";
    if (e.status === 403 || e.status === 404) return "errors:denied";
    if (e.status === 422) return "procurement:invalid";
  }
  return "errors:network";
}
