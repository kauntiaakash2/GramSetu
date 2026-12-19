import {
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  X,
  Languages,
  Wifi,
  WifiOff,
  Sprout,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { formatNumber } from "../locales";

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <Sprout aria-hidden />
      </span>
      GramSetu
    </span>
  );
}
export function Button({
  busy,
  children,
  className = "",
  ...p
}: ComponentProps<"button"> & { busy?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      className={"btn " + className}
      disabled={busy || p.disabled}
      aria-busy={busy}
    >
      {busy && <LoaderCircle size={18} aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  children,
  ...p
}: ComponentProps<"button"> & { label: string }) {
  return (
    <Button {...p} className="icon-btn" aria-label={label}>
      {children}
    </Button>
  );
}
export function Input(p: ComponentProps<"input">) {
  return <input {...p} className={"input " + (p.className ?? "")} />;
}
export function NumericInput(p: ComponentProps<"input">) {
  return <Input {...p} type="number" inputMode="decimal" />;
}
export function Select(p: ComponentProps<"select">) {
  return <select {...p} className={"input " + (p.className ?? "")} />;
}
export function Checkbox(p: ComponentProps<"input">) {
  return <input {...p} type="checkbox" />;
}
export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && (
        <small id={id + "-error"} role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={"card " + className}>{children}</section>;
}
export function Status({ children }: { children: ReactNode }) {
  return (
    <span role="status" className="status">
      {children}
    </span>
  );
}
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="alert">
      <AlertCircle size={20} aria-hidden />
      {children}
    </div>
  );
}
export function Dialog({
  title,
  open,
  onClose,
  children,
  sheet = false,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  sheet?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  const { t } = useTranslation();
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={sheet ? "sheet" : ""}
      onClose={onClose}
    >
      <header>
        <h2 id={id}>{title}</h2>
        <IconButton label={t("close")} onClick={() => ref.current?.close()}>
          <X />
        </IconButton>
      </header>
      {children}
    </dialog>
  );
}
export const Sheet = (p: ComponentProps<typeof Dialog>) => (
  <Dialog {...p} sheet />
);
export function ConfirmDialog({
  onConfirm,
  ...p
}: ComponentProps<typeof Dialog> & { onConfirm: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog {...p}>
      {p.children}
      <div className="actions">
        <Button onClick={p.onClose}>{t("cancel")}</Button>
        <Button onClick={onConfirm}>{t("continue")}</Button>
      </div>
    </Dialog>
  );
}
export function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: { id: string; cells: ReactNode[] }[];
}) {
  return (
    <>
      <table className="data-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              {r.cells.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="member-cards" aria-label={caption}>
        {rows.map((r) => (
          <li key={r.id}>
            {r.cells.map((cell, i) => (
              <div key={i}>
                {i > 0 && <span className="meta">{columns[i]}</span>}
                {cell}
              </div>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}
export function Pagination({
  page,
  next,
  onChange,
}: {
  page: number;
  next: boolean;
  onChange: (p: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="pagination">
      <IconButton
        disabled={!page}
        label={t("previous")}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft />
      </IconButton>
      <span>{t("page", { n: formatNumber(page + 1) })}</span>
      <IconButton
        disabled={!next}
        label={t("next")}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight />
      </IconButton>
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty" role="status">
      <Inbox aria-hidden />
      {children}
    </div>
  );
}
export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Alert>
      <div>
        {message ?? t("errors:failure")}
        {onRetry && <Button onClick={onRetry}>{t("retry")}</Button>}
      </div>
    </Alert>
  );
}
export function Skeleton() {
  const { t } = useTranslation();
  return (
    <div className="skeleton" role="status" aria-busy="true">
      {t("loading")}
    </div>
  );
}
export function Toast({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="toast">
      {children}
    </div>
  );
}
export function PageHeader({
  title,
  detail,
}: {
  title: string;
  detail?: string;
}) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {detail && <p>{detail}</p>}
    </header>
  );
}
export function Language() {
  const { t, i18n } = useTranslation();
  return (
    <label className="language">
      <Languages aria-hidden size={18} />
      <span className="sr-only">{t("language")}</span>
      <select
        value={i18n.language}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="hi" lang="hi">
          हिन्दी
        </option>
      </select>
    </label>
  );
}
function subscribe(f: () => void) {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
}
export function Connectivity() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  const { t } = useTranslation();
  return (
    <Status>
      {online ? <Wifi size={16} /> : <WifiOff size={16} />}{" "}
      {t(online ? "online" : "offline")}
    </Status>
  );
}
