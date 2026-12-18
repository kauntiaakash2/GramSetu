import {
  Component,
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { createClient } from "@supabase/supabase-js";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ApiError, profile, request } from "./api";
import "./style.css";

const hosted = import.meta.env.VITE_SUPABASE_URL
  ? createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    )
  : null;
const cache = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
const Session = createContext({
  token: "",
  change: (_token: string) => {
    void _token;
  },
});
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">Unable to open GramSetu. Reload to retry.</p>
    ) : (
      this.props.children
    );
  }
}
function Login() {
  const session = useContext(Session);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ account: string; password: string }>();
  const [failure, setFailure] = useState(false);
  if (session.token) return <Navigate to="/" replace />;
  return (
    <form
      onSubmit={handleSubmit(async (fields) => {
        setFailure(false);
        try {
          if (hosted) {
            const { data, error } = await hosted.auth.signInWithPassword({
              email: fields.account,
              password: fields.password,
            });
            if (error || !data.session) throw Error();
            session.change(data.session.access_token);
          } else {
            const data = await request(
              "/auth/demo",
              z.object({ access_token: z.string() }),
              undefined,
              fields,
            );
            session.change(data.access_token);
          }
        } catch {
          setFailure(true);
        }
      })}
    >
      <h1>GramSetu</h1>
      <label>
        {hosted ? "Email" : "Demo account"}
        <input required autoComplete="username" {...register("account")} />
      </label>
      <label>
        Password
        <input
          type="password"
          required
          autoComplete="current-password"
          {...register("password")}
        />
      </label>
      <button disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </button>
      {failure && (
        <p role="alert">
          Sign-in failed. Check your credentials and connection.
        </p>
      )}
    </form>
  );
}
function Account() {
  const session = useContext(Session);
  const result = useQuery({
    queryKey: ["me"],
    queryFn: () => request("/me", profile, session.token),
    enabled: Boolean(session.token),
  });
  if (!session.token) return <Navigate to="/login" replace />;
  return (
    <>
      <h1>GramSetu account</h1>
      {result.isPending ? (
        <p role="status">Loading account…</p>
      ) : result.isError ? (
        <p role="alert">
          {result.error instanceof ApiError && result.error.status === 401
            ? "Session expired. Sign in again."
            : "Account unavailable."}
        </p>
      ) : (
        <ul>
          {result.data.memberships.map((m) => (
            <li key={m.org_id}>
              {m.role} · {m.org_id}
            </li>
          ))}
        </ul>
      )}
      <button
        onClick={async () => {
          if (hosted) await hosted.auth.signOut({ scope: "local" });
          session.change("");
        }}
      >
        Sign out
      </button>
    </>
  );
}
function App() {
  const [token, setToken] = useState("");
  function change(value: string) {
    cache.clear();
    setToken(value);
  }
  useEffect(() => {
    if (!hosted) return;
    const { data } = hosted.auth.onAuthStateChange((_, s) =>
      change(s?.access_token ?? ""),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <Session.Provider value={{ token, change }}>
      <main>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Account />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </Session.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <BrowserRouter>
      <QueryClientProvider client={cache}>
        <App />
      </QueryClientProvider>
    </BrowserRouter>
  </Boundary>,
);
