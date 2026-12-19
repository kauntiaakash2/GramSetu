import {
  NewOrder,
  OrderDetail,
  Orders,
  OrderSummary,
} from "../features/orders/Orders";
import { useEffect, useState, type ReactNode } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  House,
  LayoutGrid,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UsersRound,
  UserRound,
  ShoppingBasket,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import { ApiError, profile, request } from "../api";
import { type Member, type Role, useSession } from "../auth/session";
import {
  Alert,
  Brand,
  Button,
  Card,
  Connectivity,
  ErrorState,
  IconButton,
  Language,
  PageHeader,
  Select,
  Sheet,
  Skeleton,
} from "../components/ui";
import { Farmers } from "../features/Farmers";

export function Permission({
  role,
  allowed,
  children,
  fallback = null,
}: {
  role: Role;
  allowed: Role;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return role === allowed ? children : fallback;
}
export function NavItem({
  to,
  icon: Icon,
  children,
}: {
  to: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) => "nav-item " + (isActive ? "selected" : "")}
    >
      <Icon size={20} aria-hidden />
      {children}
    </NavLink>
  );
}
function Organization({ member }: { member: Member }) {
  const { t } = useTranslation();
  return (
    <dl className="identity">
      <dt>{t("role")}</dt>
      <dd>{t(member.role)}</dd>
      <dt>{t("orgId")}</dt>
      <dd>
        <code>{member.org_id}</code>
      </dd>
    </dl>
  );
}
function AccountMenu({ onLogout }: { onLogout: () => void }) {
  const { t } = useTranslation(),
    [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        label={t("accessibility:openMenu")}
        onClick={() => setOpen(true)}
      >
        <UserRound />
      </IconButton>
      <Sheet
        title={t("navigation:account")}
        open={open}
        onClose={() => setOpen(false)}
      >
        <Link
          className="nav-item"
          to="/settings"
          onClick={() => setOpen(false)}
        >
          <Settings />
          {t("navigation:settings")}
        </Link>
        <Button
          onClick={() => {
            setOpen(false);
            onLogout();
          }}
        >
          <LogOut />
          {t("auth:out")}
        </Button>
      </Sheet>
    </>
  );
}
function Breadcrumbs({ label }: { label: string }) {
  const { t } = useTranslation();
  return (
    <nav className="crumbs" aria-label={t("navigation:breadcrumb")}>
      <LayoutGrid size={16} />
      <Link to="/">{t("navigation:workspace")}</Link>
      <ChevronRight size={14} />
      <span aria-current="page">{label}</span>
    </nav>
  );
}
function Message({ missing = false }: { missing?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader
        title={t(missing ? "errors:missing" : "errors:forbidden")}
        detail={t(missing ? "errors:unknown" : "errors:denied")}
      />
      <Link className="btn" to="/">
        {t("back")}
      </Link>
    </>
  );
}
function Overview({ member, user }: { member: Member; user: string }) {
  const { t } = useTranslation(),
    role = member.role;
  return (
    <>
      <div className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="rule" />
            {t("navigation:overview")}
          </span>
          <h1>{t("dashboard:" + role)}</h1>
          <p>{t("tag")}</p>
        </div>
        <div className="hero-art" aria-hidden="true" />
      </div>
      <div className="section-label">
        <h2>{t("dashboard:access")}</h2>
        <span />
      </div>
      <div className="work-grid">
        <Card className="feature-card">
          <span className="tile-icon">
            {role === "coordinator" ? (
              <UsersRound />
            ) : role === "buyer" ? (
              <ShoppingBasket />
            ) : (
              <ShieldCheck />
            )}
          </span>
          <h3>
            {t(
              role === "coordinator"
                ? "farmers:title"
                : role === "buyer"
                  ? "dashboard:procurement"
                  : "common:admin",
            )}
          </h3>
          {role === "buyer" ? (
            <Link className="text-link" to="/orders/new">
              {t("procurement:new")}
            </Link>
          ) : (
            <p>
              {t(
                role === "coordinator"
                  ? "dashboard:registryText"
                  : "dashboard:restricted",
              )}
            </p>
          )}
          <Permission role={role} allowed="coordinator">
            <Link to="/farmers" className="text-link">
              {t("dashboard:open")} <ArrowRight size={18} />
            </Link>
          </Permission>
        </Card>
        <Card className="feature-card">
          <span className="tile-icon light">
            <Building2 />
          </span>
          <h3>{t("dashboard:identity")}</h3>
          <Organization member={member} />
        </Card>
      </div>
      {role !== "admin" && <OrderSummary member={member} user={user} />}
      <Link className="settings-row" to="/settings">
        <Settings />
        <div>
          <strong>{t("navigation:settings")}</strong>
          <p>{t("dashboard:preferences")}</p>
        </div>
        <ChevronRight />
      </Link>
    </>
  );
}
function Shell({ members, user }: { members: Member[]; user: string }) {
  const { t } = useTranslation(),
    s = useSession(),
    [selected, setSelected] = useState(""),
    [drawer, setDrawer] = useState(false),
    [failed, setFailed] = useState(false);
  const member = members.find((m) => m.org_id === selected) ?? members[0],
    role = member.role,
    home = "/" + role;
  const { pathname } = useLocation();
  const nav = (
    <>
      <NavItem to={home} icon={House}>
        {t("navigation:overview")}
      </NavItem>
      <Permission role={role} allowed="coordinator">
        <NavItem to="/farmers" icon={UsersRound}>
          {t("farmers:title")}
        </NavItem>
      </Permission>
      {role !== "admin" && (
        <NavItem to="/orders" icon={ShoppingBasket}>
          {t("procurement:orders")}
        </NavItem>
      )}
      <NavItem to="/settings" icon={Settings}>
        {t("navigation:settings")}
      </NavItem>
    </>
  );
  const logout = async () => {
    try {
      await s.logout();
    } catch {
      setFailed(true);
    }
  };
  const label = t(
    pathname.startsWith("/orders")
      ? "procurement:orders"
      : pathname === "/farmers"
        ? "farmers:title"
        : pathname === "/settings"
          ? "navigation:settings"
          : "navigation:overview",
  );
  return (
    <div className="shell">
      <a className="skip" href="#content">
        {t("navigation:skip")}
      </a>
      <aside className="sidebar">
        <Brand />
        <div className="side-section">{t("navigation:workspace")}</div>
        <nav aria-label={t("navigation:main")}>{nav}</nav>
        <div className="side-foot">
          <Building2 />
          <div>
            <span>{t("org")}</span>
            <code>{member.org_id}</code>
          </div>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <span className="mobile-brand">
            <Brand />
          </span>
          <Breadcrumbs label={label} />
          <div className="top-actions">
            <Connectivity />
            <Language />
            <AccountMenu onLogout={logout} />
          </div>
        </header>
        <main id="content" tabIndex={-1} key={member.org_id}>
          {failed && (
            <Alert>
              {t("errors:network")}{" "}
              <Button onClick={logout}>{t("auth:out")}</Button>
            </Alert>
          )}
          <Routes>
            <Route
              path="/orders"
              element={
                role === "admin" ? (
                  <Message />
                ) : (
                  <Orders member={member} user={user} />
                )
              }
            />
            <Route
              path="/orders/new"
              element={
                role === "buyer" ? (
                  <NewOrder member={member} user={user} />
                ) : (
                  <Message />
                )
              }
            />
            <Route
              path="/orders/:id"
              element={
                role === "admin" ? (
                  <Message />
                ) : (
                  <OrderDetail member={member} user={user} />
                )
              }
            />
            <Route path="/" element={<Navigate to={home} replace />} />
            {(["coordinator", "buyer", "admin"] as const).map((r) => (
              <Route
                key={r}
                path={"/" + r}
                element={
                  <Permission role={role} allowed={r} fallback={<Message />}>
                    <Overview member={member} user={user} />
                  </Permission>
                }
              />
            ))}
            <Route
              path="/farmers"
              element={
                <Permission
                  role={role}
                  allowed="coordinator"
                  fallback={<Message />}
                >
                  <Farmers user={user} org={member.org_id} />
                </Permission>
              }
            />
            <Route
              path="/settings"
              element={
                <>
                  <PageHeader title={t("navigation:settings")} />
                  <Card>
                    <h2>{t("dashboard:details")}</h2>
                    <Organization member={member} />
                    <dl className="identity">
                      <dt>{t("userId")}</dt>
                      <dd>
                        <code>{user}</code>
                      </dd>
                    </dl>
                    {members.length > 1 && (
                      <label>
                        {t("orgSelect")}
                        <Select
                          value={member.org_id}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          {members.map((m) => (
                            <option key={m.org_id} value={m.org_id}>
                              {t(m.role)} · {m.org_id}
                            </option>
                          ))}
                        </Select>
                      </label>
                    )}
                    <Language />
                    <Button onClick={logout}>
                      <LogOut size={18} />
                      {t("auth:out")}
                    </Button>
                  </Card>
                </>
              }
            />
            <Route path="*" element={<Message missing />} />
          </Routes>
        </main>
      </div>
      <nav className="bottom-nav" aria-label={t("navigation:mobile")}>
        <NavItem to={home} icon={House}>
          {t("navigation:overview")}
        </NavItem>
        {role === "coordinator" && (
          <NavItem to="/farmers" icon={BookOpen}>
            {t("farmers:title")}
          </NavItem>
        )}
        <button onClick={() => setDrawer(true)}>
          <Menu size={20} />
          {t("navigation:more")}
        </button>
      </nav>
      <Sheet
        title={t("navigation:more")}
        open={drawer}
        onClose={() => setDrawer(false)}
      >
        <div onClick={() => setDrawer(false)}>{nav}</div>
        <Connectivity />
      </Sheet>
    </div>
  );
}
export function ProtectedRoute() {
  const s = useSession(),
    { t } = useTranslation();
  const me = useQuery({
    queryKey: ["me"],
    enabled: !!s.token,
    refetchInterval: 60_000,
    queryFn: ({ signal }) =>
      request("/me", profile, s.token, undefined, signal),
  });
  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) s.expire();
  }, [me.error, s.expire]);
  if (!s.token) return <Navigate to="/login" replace />;
  if (me.isPending)
    return (
      <main className="standalone">
        <Skeleton />
      </main>
    );
  if (me.isError)
    return (
      <main className="standalone">
        <ErrorState
          message={
            me.error instanceof ApiError && me.error.status === 403
              ? t("errors:denied")
              : undefined
          }
          onRetry={() => void me.refetch()}
        />
        <Button onClick={() => void s.logout().catch(() => s.expire())}>
          {t("auth:out")}
        </Button>
      </main>
    );
  return (
    <Shell
      key={me.data.user_id}
      user={me.data.user_id}
      members={me.data.memberships}
    />
  );
}
