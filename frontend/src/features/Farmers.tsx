import { useWrite, errorKey } from "./orders/data";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Search, UserRound } from "lucide-react";
import { z } from "zod";
import { request, ApiError } from "../api";
import { useSession } from "../auth/session";
import {
  Card,
  Button,
  Alert,
  DataTable,
  Empty,
  ErrorState,
  Input,
  PageHeader,
  Pagination,
  Skeleton,
} from "../components/ui";
import { formatNumber } from "../locales";

const records = z.array(z.object({ id: z.uuid(), display_name: z.string() }));
const size = 20;
export function Farmers({ org, user }: { org: string; user: string }) {
  const { t } = useTranslation(),
    { token, expire } = useSession(),
    [page, setPage] = useState(0),
    [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["farmers", user, org, page],
    queryFn: ({ signal }) =>
      request(
        "/organizations/" +
          org +
          "/farmers?offset=" +
          page * size +
          "&limit=" +
          (size + 1),
        records,
        token,
        undefined,
        signal,
      ),
  });
  const cache = useQueryClient(),
    [name, setName] = useState(""),
    [notice, setNotice] = useState("");
  const register = useWrite(
    { user, member: { role: "coordinator", org_id: org } },
    records.element,
  );
  const status = q.error instanceof ApiError ? q.error.status : 0;
  useEffect(() => {
    if (status === 401) expire();
  }, [status, expire]);
  const rows = (q.data ?? [])
    .slice(0, size)
    .filter((r) =>
      (r.display_name + " " + r.id)
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
    );
  return (
    <>
      <PageHeader title={t("farmers:title")} detail={t("farmers:intro")} />
      <Card>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await register.mutateAsync({
                path: "/farmers",
                body: { display_name: name.trim() },
              });
              setName("");
              setNotice("allocation:registerOk");
              await cache.invalidateQueries({
                queryKey: ["farmers", user, org],
              });
            } catch {
              /* rendered below */
            }
          }}
        >
          <label>
            {t("allocation:name")}
            <Input
              value={name}
              maxLength={120}
              required
              onChange={(e) => {
                setName(e.target.value);
                setNotice("");
              }}
            />
          </label>
          <Button
            type="submit"
            busy={register.isPending}
            disabled={!name.trim()}
          >
            {t("allocation:addFarmer")}
          </Button>
          {register.error && <Alert>{t(errorKey(register.error))}</Alert>}
          <span role="status">{notice && t(notice)}</span>
        </form>
      </Card>
      <Card>
        <div className="registry-tools">
          <h2>{t("farmers:list")}</h2>
          <label className="search">
            <Search size={18} />
            <Input
              type="search"
              aria-label={t("farmers:search")}
              placeholder={t("farmers:search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        {q.isPending ? (
          <Skeleton />
        ) : q.isError ? (
          <ErrorState
            message={
              status === 403 || status === 404 ? t("errors:denied") : undefined
            }
            onRetry={() => void q.refetch()}
          />
        ) : (
          <>
            {rows.length ? (
              <DataTable
                caption={t("farmers:list")}
                columns={[t("farmers:name"), t("farmers:id")]}
                rows={rows.map((r) => ({
                  id: r.id,
                  cells: [
                    <span className="farmer-name">
                      <span className="avatar">
                        <UserRound size={17} />
                      </span>
                      {r.display_name}
                    </span>,
                    <code>{r.id}</code>,
                  ],
                }))}
              />
            ) : (
              <Empty>{t(search ? "farmers:noMatch" : "farmers:empty")}</Empty>
            )}
            <footer className="registry-footer">
              <span>
                {t("farmers:shown", { n: formatNumber(rows.length) })}
              </span>
              <Pagination
                page={page}
                next={q.data.length > size}
                onChange={(n) => {
                  setSearch("");
                  setPage(n);
                }}
              />
            </footer>
          </>
        )}
      </Card>
    </>
  );
}
