import { AllocationPanel } from "../allocation/Allocation";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Alert,
  Button,
  Card,
  DataTable,
  Dialog,
  Empty,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Skeleton,
} from "../../components/ui";
import {
  formatAggregate,
  formatDate,
  formatNumber,
  formatINR,
} from "../../locales";
import {
  catalogue,
  events,
  errorKey,
  form,
  gross,
  order,
  pageSchema,
  scaled,
  status,
  suppliers,
  totals,
  useCommand,
  useRead,
  type Scope,
} from "./data";

export function OrderSummary(scope: Scope) {
  const { t } = useTranslation(),
    q = useRead(scope, "/orders/summary", totals);
  return (
    <Card>
      <h2>{t("procurement:summary")}</h2>
      {q.isPending ? (
        <Skeleton />
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : (
        <div className="work-grid">
          {(["REQUESTED", "CONFIRMED", "ALLOCATED"] as const).map((s) => {
            const row = q.data.find((r) => r.status === s);
            return (
              <div key={s}>
                <strong>
                  {t("procurement:" + s)} · {formatNumber(row?.count ?? 0)}
                </strong>
                <p>
                  {t("procurement:qty")} ·{" "}
                  {formatAggregate(row?.requested_g ?? "0", "kg")}
                </p>
                <p>
                  {t(
                    "procurement:" +
                      (s === "REQUESTED" ? "proposedGross" : "confirmedGross"),
                  )}{" "}
                  · {formatAggregate(row?.gross_paise ?? "0", "INR")}
                </p>
              </div>
            );
          })}
        </div>
      )}
      <Link className="text-link" to="/orders">
        {t("procurement:list")}
      </Link>
    </Card>
  );
}
export function Orders(scope: Scope) {
  const { t } = useTranslation(),
    [filter, setFilter] = useState(""),
    [page, setPage] = useState(0),
    q = useRead(
      scope,
      "/orders?limit=20&offset=" +
        page * 20 +
        (filter ? "&status=" + filter : ""),
      pageSchema,
    );
  return (
    <>
      <PageHeader
        title={t(
          "procurement:" +
            (scope.member.role === "buyer" ? "orders" : "incoming"),
        )}
      />
      <Card>
        <div className="registry-tools">
          <label>
            {t("procurement:filter")}
            <Select
              value={filter}
              onChange={(e) => {
                setPage(0);
                setFilter(e.target.value);
              }}
            >
              <option value="">{t("procurement:all")}</option>
              {status.options.map((s) => (
                <option key={s} value={s}>
                  {t("procurement:" + s)}
                </option>
              ))}
            </Select>
          </label>
          {scope.member.role === "buyer" && (
            <Link className="btn primary" to="/orders/new">
              {t("procurement:new")}
            </Link>
          )}
        </div>
        {q.isPending ? (
          <Skeleton />
        ) : q.isError ? (
          <ErrorState
            message={t(errorKey(q.error))}
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            {q.data.items.length ? (
              <DataTable
                caption={t("procurement:orders")}
                columns={["ref", "qty", "gross", "filter"].map((k) =>
                  t("procurement:" + k),
                )}
                rows={q.data.items.map((o) => ({
                  id: o.id,
                  cells: [
                    <Link className="text-link" to={"/orders/" + o.id}>
                      {o.reference}
                    </Link>,
                    formatNumber(o.requested_g / 1000),
                    formatINR(o.gross_paise),
                    t("procurement:" + o.status),
                  ],
                }))}
              />
            ) : (
              <Empty>{t("procurement:empty")}</Empty>
            )}
            <Pagination
              page={page}
              next={(page + 1) * 20 < q.data.total}
              onChange={setPage}
            />
          </>
        )}
      </Card>
    </>
  );
}
export function NewOrder(scope: Scope) {
  const { t, i18n } = useTranslation(),
    products = useRead(scope, "/products", catalogue),
    partners = useRead(scope, "/suppliers", suppliers),
    mutation = useCommand(scope),
    navigate = useNavigate();
  const {
    register,
    watch,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof form>>({
    defaultValues: { qty: "", price: "", grade: "" },
  });
  const values = watch(),
    product = products.data?.find((p) => p.id === values.product_id);
  if (products.isPending || partners.isPending) return <Skeleton />;
  if (products.isError || partners.isError)
    return (
      <ErrorState
        onRetry={() => {
          void products.refetch();
          void partners.refetch();
        }}
      />
    );
  if (!products.data.length || !partners.data.length)
    return <Empty>{t("procurement:unavailable")}</Empty>;
  const keys = [
    "fpo_id",
    "product_id",
    "grade",
    "qty",
    "price",
    "destination",
    "delivery_due",
    "payment_due",
  ] as const;
  const labels = {
    fpo_id: "supplier",
    product_id: "product",
    grade: "grade",
    qty: "qty",
    price: "price",
    destination: "destination",
    delivery_due: "delivery",
    payment_due: "payment",
  };
  const choices: Partial<
    Record<(typeof keys)[number], { id: string; name: string }[]>
  > = {
    fpo_id: partners.data,
    product_id: products.data.map((p) => ({
      id: p.id,
      name: i18n.language === "hi" ? p.name_hi : p.name,
    })),
    grade: (product?.grades ?? []).map((g) => ({ id: g, name: g })),
  };
  return (
    <>
      <PageHeader title={t("procurement:new")} />
      <Card>
        <form
          noValidate
          onSubmit={handleSubmit(async (raw) => {
            const parsed = form.safeParse(raw);
            if (!parsed.success) {
              for (const issue of parsed.error.issues)
                setError(issue.path[0] as keyof typeof labels, {
                  message: "invalid",
                });
              return;
            }
            const { qty, price, ...terms } = parsed.data;
            try {
              const saved = await mutation.mutateAsync({
                path: "/orders",
                body: {
                  ...terms,
                  requested_g: scaled(qty, 3),
                  price_paise_per_kg: scaled(price, 2),
                  currency: "INR",
                  payment_terms: "BY_DUE_DATE",
                },
              });
              navigate("/orders/" + saved.id);
            } catch {
              /* mutation error rendered below */
            }
          })}
        >
          <div className="order-form">
            {keys.map((k) => {
              const props = {
                id: k,
                ...register(k),
                "aria-invalid": !!errors[k],
                "aria-describedby": errors[k] ? k + "-error" : undefined,
              };
              return (
                <Field
                  key={k}
                  id={k}
                  label={t("procurement:" + labels[k])}
                  error={errors[k] ? t("procurement:invalid") : undefined}
                >
                  {choices[k] ? (
                    <Select {...props}>
                      <option value="">{t("procurement:choose")}</option>
                      {choices[k]?.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      {...props}
                      type={k.endsWith("due") ? "date" : "text"}
                      inputMode={
                        k === "qty" || k === "price" ? "decimal" : undefined
                      }
                    />
                  )}
                </Field>
              );
            })}
          </div>
          <p>
            {t("procurement:term")} · {t("procurement:due")}
          </p>
          <p className="order-value">
            {t("procurement:preview")} ·{" "}
            {formatINR(
              gross(scaled(values.qty ?? "", 3), scaled(values.price ?? "", 2)),
            )}
          </p>
          {mutation.error && <Alert>{t(errorKey(mutation.error))}</Alert>}
          <Button type="submit" className="primary" busy={isSubmitting}>
            {t("procurement:submit")}
          </Button>
        </form>
      </Card>
    </>
  );
}

export function OrderDetail(scope: Scope) {
  const { id } = useParams(),
    { t, i18n } = useTranslation(),
    productNames = useRead(scope, "/products", catalogue),
    q = useRead(scope, "/orders/" + id, order),
    history = useRead(scope, "/orders/" + id + "/history", events),
    mutation = useCommand(scope);
  const [action, setAction] = useState(""),
    [reason, setReason] = useState(""),
    [version, setVersion] = useState(0);
  if (q.isPending) return <Skeleton />;
  if (q.isError)
    return (
      <ErrorState
        message={t(errorKey(q.error))}
        onRetry={() => void q.refetch()}
      />
    );
  const o = q.data,
    dates = (d: string) => formatDate(new Date(d + "T12:00:00Z"));
  const rows = [
    ["buyer", o.buyer_org_id],
    ["supplier", o.fpo_id],
    [
      "product",
      i18n.language === "hi"
        ? (productNames.data?.find((p) => p.id === o.product_id)?.name_hi ??
          o.commodity)
        : o.commodity,
    ],
    ["grade", o.grade],
    ["qty", formatNumber(o.requested_g / 1000)],
    ["price", formatINR(o.price_paise_per_kg)],
    ["gross", formatINR(o.gross_paise)],
    ["delivery", dates(o.delivery_due)],
    ["destination", o.destination],
    ["term", t("procurement:due")],
    ["payment", dates(o.payment_due)],
  ];
  const actions =
    o.status === "CANCELLED" || o.status === "ALLOCATED"
      ? []
      : scope.member.role === "coordinator" && o.status === "REQUESTED"
        ? ["confirm", "decline", "cancel"]
        : ["cancel"];
  return (
    <>
      <PageHeader title={o.reference} detail={t("procurement:" + o.status)} />
      <Card>
        <h2>{t("procurement:terms")}</h2>
        <dl className="order-form">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{t("procurement:" + k)}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {o.reason && (
          <p>
            {t("procurement:reason")} · {o.reason}
          </p>
        )}
        {o.status === "CONFIRMED" && <p>{t("procurement:next")}</p>}
        <div className="order-actions">
          {actions.map((a) => (
            <Button
              key={a}
              onClick={() => {
                mutation.reset();
                setReason("");
                setVersion(o.version);
                setAction(a);
              }}
            >
              {t("procurement:" + a)}
            </Button>
          ))}
        </div>
        {mutation.error && !action && (
          <Alert>{t(errorKey(mutation.error))}</Alert>
        )}
      </Card>
      {(o.status === "CONFIRMED" || o.status === "ALLOCATED") && (
        <AllocationPanel
          {...scope}
          id={o.id}
          product={o.product_id}
          grade={o.grade}
          requested={o.requested_g}
          payment={dates(o.payment_due)}
        />
      )}
      <Card>
        <h2>{t("procurement:history")}</h2>
        {history.isPending ? (
          <Skeleton />
        ) : history.isError ? (
          <ErrorState onRetry={() => void history.refetch()} />
        ) : (
          <ol>
            {history.data.map((e, index) => (
              <li key={e.action + index}>
                <strong>{t("procurement:" + e.action)}</strong> ·{" "}
                {formatDate(new Date(e.created_at))}
                <p>
                  {t("procurement:activityOrg")} · {e.org_id}
                </p>
                {e.reason && <p>{e.reason}</p>}
              </li>
            ))}
          </ol>
        )}
      </Card>
      <Dialog
        open={!!action}
        title={action ? t("procurement:" + action) : ""}
        onClose={() => setAction("")}
      >
        {action === "confirm" ? (
          <div>
            <p>{t("procurement:commit")}</p>
            <dl className="identity">
              {rows
                .filter(([key]) => ["qty", "price", "gross"].includes(key))
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{t("procurement:" + key)}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </div>
        ) : (
          <Field id="reason" label={t("procurement:reason")}>
            <Input
              id="reason"
              value={reason}
              maxLength={500}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        {mutation.error && <Alert>{t(errorKey(mutation.error))}</Alert>}
        <Button
          className="primary"
          busy={mutation.isPending}
          disabled={action !== "confirm" && reason.trim().length < 3}
          onClick={async () => {
            try {
              await mutation.mutateAsync({
                path: "/orders/" + id + "/" + action,
                body:
                  action === "confirm"
                    ? {
                        expected_version: version,
                        terms_version: o.terms_version,
                      }
                    : { expected_version: version, reason: reason.trim() },
              });
              setAction("");
            } catch (e) {
              if (errorKey(e) === "procurement:conflict") setAction("");
            }
          }}
        >
          {t("procurement:save")}
        </Button>
      </Dialog>
    </>
  );
}
