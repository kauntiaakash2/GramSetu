import { z } from "zod";
export const receipt = z.object({
  id: z.uuid(),
  version: z.number(),
  status: z.string(),
});
export function amount(value: string, scale: number) {
  if (
    !/^\d+(\.\d+)?$/.test(value) ||
    (value.split(".")[1]?.length ?? 0) > scale
  )
    return NaN;
  const [whole, frac = ""] = value.split(".");
  const n = Number(whole) * 10 ** scale + Number(frac.padEnd(scale, "0"));
  return Number.isSafeInteger(n) ? n : NaN;
}
