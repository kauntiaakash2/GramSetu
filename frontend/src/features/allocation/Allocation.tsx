import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Input,
  Skeleton,
} from "../../components/ui";
import { ApiError } from "../../api";
import { formatNumber } from "../../locales";
import { errorKey, type Scope, useRead, useWrite } from "../orders/data";
import { Economics } from "./Economics";
const progress = z.object({
  committed_g: z.number(),
  requested_g: z.number(),
  version: z.number(),
  status: z.string(),
});
const inventory = z.object({
  version: z.number(),
  snapshot: z.string(),
  shortage_g: z.number(),
  rows: z.array(
    z.object({
      farmer_id: z.uuid(),
      display_name: z.string(),
      eligible: z.boolean(),
      available_g: z.number(),
      capacity_g: z.number(),
      committed_g: z.number(),
      proposed_g: z.number(),
      reserved_elsewhere_g: z.number(),
    }),
  ),
});
import { amount, receipt } from "./data";
type Props = Scope & {
  id: string;
  requested: number;
  product: string;
  grade: string;
  payment: string;
};
export function AllocationPanel(p: Props) {
  const { t } = useTranslation();
  const q = useRead(p, "/orders/" + p.id + "/allocation/progress", progress);
  return (
    <>
      <Card>
        <h2>{t("allocation:title")}</h2>
        {q.isPending ? (
          <Skeleton />
        ) : q.isError ? (
          <ErrorState onRetry={() => void q.refetch()} />
        ) : (
          <p>
            {t("allocation:progress")} ·{" "}
            {formatNumber(q.data.committed_g / 1000)} /{" "}
            {formatNumber(q.data.requested_g / 1000)}
          </p>
        )}
      </Card>
      {p.member.role === "coordinator" && <PrivateAllocation {...p} />}
    </>
  );
}
function PrivateAllocation(p: Props) {
  const { t } = useTranslation();
  const [conflict, setConflict] = useState(false);
  const q = useRead(p, "/orders/" + p.id + "/allocation", inventory);
  if (q.isPending) return <Skeleton />;
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  return (
    <>
      {conflict && <Alert>{t("procurement:conflict")}</Alert>}
      <Editor
        {...p}
        key={q.data.snapshot}
        data={q.data}
        onConflict={setConflict}
      />
      <Economics
        {...p}
        key={q.data.version}
        names={Object.fromEntries(
          q.data.rows.map((r) => [r.farmer_id, r.display_name]),
        )}
      />
    </>
  );
}
function Editor(
  p: Props & {
    data: z.infer<typeof inventory>;
    onConflict: (value: boolean) => void;
  },
) {
  const { t } = useTranslation(),
    write = useWrite(p, receipt),
    [release, setRelease] = useState(false),
    [invalid, setInvalid] = useState(false);
  const init = (key: "available_g" | "committed_g" | "proposed_g") =>
    Object.fromEntries(
      p.data.rows.map((r) => [r.farmer_id, String(r[key] / 1000)]),
    );
  const [stock, setStock] = useState(() => init("available_g")),
    [commit, setCommit] = useState(() => init("committed_g"));
  async function save(
    mode: "availability" | "commitments",
    finalize = false,
    clear = false,
  ) {
    const values = mode === "availability" ? stock : commit;
    const lines = clear
      ? []
      : Object.entries(values).map(([farmer_id, value]) => ({
          farmer_id,
          grams: amount(value, 3),
        }));
    if (lines.some((l) => !Number.isFinite(l.grams) || l.grams > 1e9)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    p.onConflict(false);
    await write
      .mutateAsync({
        path: "/orders/" + p.id + "/" + mode,
        method: "PUT",
        body: {
          lines: lines.map(({ farmer_id, grams }) => ({
            farmer_id,
            [mode === "availability" ? "available_g" : "committed_g"]: grams,
          })),
          snapshot: p.data.snapshot,
          expected_version: p.data.version,
          ...(mode === "commitments" ? { finalize } : {}),
        },
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 409)
          p.onConflict(true);
      });
  }
  return (
    <Card>
      <h2>{t("allocation:selection")}</h2>
      <p>
        {t("allocation:short")} · {formatNumber(p.data.shortage_g / 1000)}
      </p>
      {p.data.rows.map((r) => (
        <fieldset key={r.farmer_id} className="farmer-stock">
          <legend>
            {r.display_name} ·{" "}
            {t("allocation:" + (r.eligible ? "eligible" : "inactive"))}
          </legend>
          <p>
            {t("allocation:elsewhere")} ·{" "}
            {formatNumber(r.reserved_elsewhere_g / 1000)}
          </p>
          <div className="order-form">
            {(["stock", "commit"] as const).map((k) => (
              <label key={k}>
                {t("allocation:" + (k === "stock" ? "capacity" : "commit"))}
                <Input
                  inputMode="decimal"
                  value={(k === "stock" ? stock : commit)[r.farmer_id]}
                  onChange={(e) =>
                    (k === "stock" ? setStock : setCommit)((old) => ({
                      ...old,
                      [r.farmer_id]: e.target.value,
                    }))
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {(invalid || write.error) && (
        <Alert>
          {t(invalid ? "allocation:validation" : errorKey(write.error))}
        </Alert>
      )}
      <div className="order-actions">
        <Button
          busy={write.isPending}
          onClick={() => void save("availability")}
        >
          {t("allocation:stock")}
        </Button>
        <Button onClick={() => setCommit(init("proposed_g"))}>
          {t("allocation:use")}
        </Button>
        <Button busy={write.isPending} onClick={() => void save("commitments")}>
          {t("allocation:save")}
        </Button>
        <Button
          className="primary"
          busy={write.isPending}
          onClick={() => void save("commitments", true)}
        >
          {t("allocation:final")}
        </Button>
        <Button onClick={() => setRelease(true)}>
          {t("allocation:release")}
        </Button>
      </div>
      <ConfirmDialog
        title={t("allocation:release")}
        open={release}
        onClose={() => setRelease(false)}
        onConfirm={() => {
          setRelease(false);
          void save("commitments", false, true);
        }}
      >
        {t("allocation:releaseHelp")}
      </ConfirmDialog>
    </Card>
  );
}
