import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { ApiError, request } from "../../api";
import { useSession } from "../../auth/session";
import {
  Alert,
  Button,
  Card,
  ErrorState,
  Input,
  Skeleton,
} from "../../components/ui";
import { formatINR, formatNumber } from "../../locales";
import { type Scope, errorKey, useRead, useWrite } from "../orders/data";
import { amount, receipt } from "./data";
const categories = ["transport", "packaging", "handling", "other"] as const,
  parties = ["farmer", "buyer", "fpo"] as const;
const cost = z.object({
  category: z.enum(categories),
  borne_by: z.enum(parties),
  amount_paise: z.number(),
});
const quote = z.object({
  product_id: z.uuid(),
  grade: z.string(),
  quantity_g: z.number(),
  price_paise_per_kg: z.number(),
  quoted_at: z.string(),
  valid_until: z.string(),
  payment_terms: z.string(),
});
const scenario = z.object({
  rejected_g: z.number(),
  salvage_paise: z.number(),
  salvage_note: z.string(),
  costs: z.array(cost),
  quote: quote.nullable(),
});
const ratio = z.object({ numerator: z.string(), denominator: z.string() });
const result = z.object({
  projected_dispatch_g: z.number(),
  accepted_g: z.number(),
  rejected_g: z.number(),
  contract_gross_paise: z.number(),
  expected_gross_paise: z.number(),
  farmer_cost_paise: z.number(),
  salvage_paise: z.number(),
  net_paise: z.number(),
  net_paise_per_kg: ratio,
  review_required: z.boolean(),
  comparison: z
    .object({
      alternative_paise: z.number(),
      difference_paise: z.number(),
      advantage_percent: ratio.nullable(),
      parity_rejection_g: z.number().nullable(),
    })
    .nullable(),
  entitlements: z.array(
    z.object({
      farmer_id: z.uuid(),
      accepted_g: z.number(),
      entitlement_paise: z.number(),
    }),
  ),
});
const saved = z.object({
  version: z.number(),
  scenario: scenario.nullable(),
  result: result.nullable(),
});
type Props = Scope & {
  id: string;
  requested: number;
  product: string;
  grade: string;
  payment: string;
  names: Record<string, string>;
};
function decimal(r: z.infer<typeof ratio>) {
  return Number(r.numerator) / Number(r.denominator);
}
export function Economics(p: Props) {
  const q = useRead(p, "/orders/" + p.id + "/estimate", saved);
  if (q.isPending) return <Skeleton />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  return <Estimator {...p} key={q.data.version} saved={q.data} />;
}
function Estimator(p: Props & { saved: z.infer<typeof saved> }) {
  const { t } = useTranslation(),
    s = p.saved.scenario,
    write = useWrite(p, receipt),
    session = useSession();
  const [rejection, reject] = useState(String((s?.rejected_g ?? 0) / 1000)),
    [salvage, setSalvage] = useState(String((s?.salvage_paise ?? 0) / 100)),
    [note, setNote] = useState(s?.salvage_note ?? "");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (s?.costs ?? []).map((c) => [
        c.category + c.borne_by,
        String(c.amount_paise / 100),
      ]),
    ),
  );
  const initial = s?.quote,
    day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  const [include, setInclude] = useState(!!initial),
    [fields, setFields] = useState({
      quotePrice: initial ? String(initial.price_paise_per_kg / 100) : "",
      quoteQty: String((initial?.quantity_g ?? p.requested) / 1000),
      quoteGrade: initial?.grade ?? p.grade,
      quoted: initial?.quoted_at ?? day,
      valid: initial?.valid_until ?? day,
      traderTerms: initial?.payment_terms ?? "",
    });
  const [dirty, setDirty] = useState(false),
    [invalid, setInvalid] = useState(false);
  const path = "/orders/" + p.id + "/estimate";
  const preview = useMutation({
    networkMode: "always",
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401) session.expire();
    },
    mutationFn: (body: Record<string, unknown>) =>
      request(path + "/preview", result, session.token, body, undefined, {
        "X-Organization-ID": p.member.org_id,
      }),
  });
  const busy = write.isPending || preview.isPending;
  function submit(save: boolean) {
    const input = {
      rejected_g: amount(rejection, 3),
      salvage_paise: amount(salvage, 2),
      salvage_note: note,
      costs: categories
        .flatMap((category) =>
          parties.map((borne_by) => ({
            category,
            borne_by,
            amount_paise: amount(values[category + borne_by] || "0", 2),
          })),
        )
        .filter((c) => c.amount_paise !== 0),
      quote: include
        ? {
            product_id: p.product,
            grade: fields.quoteGrade,
            quantity_g: amount(fields.quoteQty, 3),
            price_paise_per_kg: amount(fields.quotePrice, 2),
            quoted_at: fields.quoted,
            valid_until: fields.valid,
            payment_terms: fields.traderTerms,
          }
        : null,
    };
    if (!scenario.safeParse(input).success || input.rejected_g > p.requested) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const body = { expected_version: p.saved.version, scenario: input };
    if (save) write.mutate({ path, body });
    else preview.mutate(body);
  }
  const data = preview.data ?? (!dirty ? p.saved.result : null);
  return (
    <Card>
      <h2>{t("allocation:finance")}</h2>
      <fieldset
        disabled={busy}
        onChange={() => {
          setDirty(true);
          preview.reset();
          setInvalid(false);
          write.reset();
        }}
      >
        <p>
          {t("allocation:dispatch")} · {formatNumber(p.requested / 1000)}
        </p>
        <div className="order-form">
          <label>
            {t("allocation:rejected")}
            <Input
              inputMode="decimal"
              value={rejection}
              onChange={(e) => reject(e.target.value)}
            />
          </label>
          <label>
            {t("allocation:sensitivity")} ·{" "}
            {formatNumber((Number(rejection) * 100000) / p.requested)}
            <input
              className="w-full"
              type="range"
              min={0}
              max={100}
              step={1}
              value={
                Math.min(100, (Number(rejection) * 100000) / p.requested) || 0
              }
              onChange={(e) =>
                reject(
                  String(
                    Math.round((p.requested * Number(e.target.value)) / 100) /
                      1000,
                  ),
                )
              }
            />
          </label>
          <label>
            {t("allocation:salvage")}
            <Input
              inputMode="decimal"
              value={salvage}
              onChange={(e) => setSalvage(e.target.value)}
            />
          </label>
          <label>
            {t("allocation:note")}
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <h3>{t("allocation:costs")}</h3>
        {categories.map((c) => (
          <fieldset className="farmer-stock" key={c}>
            <legend>{t("allocation:" + c)}</legend>
            <div className="order-form">
              {parties.map((b) => (
                <label key={b}>
                  {t("allocation:" + b)}
                  <Input
                    placeholder="0"
                    inputMode="decimal"
                    value={values[c + b] ?? ""}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, [c + b]: e.target.value }))
                    }
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label className="quote-toggle">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => setInclude(e.target.checked)}
          />{" "}
          {t("allocation:quote")}
        </label>
        {include && (
          <div className="order-form">
            {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
              <label key={k}>
                {t("allocation:" + k)}
                <Input
                  type={k === "quoted" || k === "valid" ? "date" : "text"}
                  value={fields[k]}
                  onChange={(e) =>
                    setFields((f) => ({ ...f, [k]: e.target.value }))
                  }
                />
              </label>
            ))}
          </div>
        )}
        <p>
          {t("procurement:payment")} · {p.payment}
        </p>
      </fieldset>
      <div className="order-actions">
        <Button busy={busy} onClick={() => submit(false)}>
          {t("allocation:preview")}
        </Button>
        <Button busy={busy} className="primary" onClick={() => submit(true)}>
          {t("allocation:saveEst")}
        </Button>
      </div>
      {(invalid || preview.error || write.error) && (
        <Alert>
          {t(
            invalid
              ? "allocation:validation"
              : errorKey(preview.error ?? write.error),
          )}
        </Alert>
      )}
      {data && (
        <section aria-live="polite">
          <h3>
            {t("allocation:results")} ·{" "}
            {t(preview.data ? "allocation:previewLabel" : "allocation:saved")}
          </h3>
          <dl className="order-form">
            {[
              ["accepted", formatNumber(data.accepted_g / 1000)],
              ["gross", formatINR(data.expected_gross_paise)],
              ["deduct", formatINR(data.farmer_cost_paise)],
              ["net", formatINR(data.net_paise)],
              ["perkg", formatINR(decimal(data.net_paise_per_kg))],
              ...(data.comparison
                ? [
                    [
                      "alternative",
                      formatINR(data.comparison.alternative_paise),
                    ],
                    ["difference", formatINR(data.comparison.difference_paise)],
                    [
                      "advantage",
                      data.comparison.advantage_percent
                        ? formatNumber(
                            decimal(data.comparison.advantage_percent),
                          )
                        : t("allocation:unavailable"),
                    ],
                    [
                      "parity",
                      data.comparison.parity_rejection_g === null
                        ? t("allocation:never")
                        : formatNumber(
                            data.comparison.parity_rejection_g / 1000,
                          ),
                    ],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{t("allocation:" + k)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!data.comparison && <p>{t("allocation:unavailable")}</p>}
          {data.review_required && <Alert>{t("allocation:review")}</Alert>}
          <h3>{t("allocation:breakdown")}</h3>
          {data.entitlements.length ? (
            <dl>
              {data.entitlements.map((line) => (
                <div key={line.farmer_id}>
                  <dt>{p.names[line.farmer_id] ?? line.farmer_id}</dt>
                  <dd>{formatINR(line.entitlement_paise)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>{t("allocation:full")}</p>
          )}
        </section>
      )}
    </Card>
  );
}
