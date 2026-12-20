import { z } from "zod";
const base = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000/api/v1";
export const profile = z.object({
  user_id: z.uuid(),
  locale: z.string(),
  memberships: z
    .array(
      z.object({
        org_id: z.uuid(),
        role: z.enum(["buyer", "coordinator", "admin"]),
      }),
    )
    .min(1),
});
export class ApiError extends Error {
  constructor(public status: number) {
    super("Request failed");
  }
}
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  token?: string,
  body?: Record<string, unknown>,
  signal?: AbortSignal,
  headers?: Record<string, string>,
  method?: "PUT" | "POST",
): Promise<T> {
  const response = await fetch(base + path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: {
      ...headers,
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal,
    credentials: path.startsWith("/auth/demo") ? "include" : "omit",
  });
  if (!response.ok) throw new ApiError(response.status);
  return schema.parse(await response.json());
}
