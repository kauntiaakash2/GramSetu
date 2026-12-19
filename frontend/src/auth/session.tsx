import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { createClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { z } from "zod";
import { ApiError, request, profile } from "../api";
export type Member = z.infer<typeof profile>["memberships"][number];
export type Role = Member["role"];
export const hosted = import.meta.env.VITE_SUPABASE_URL
  ? createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    )
  : null;
export const localDemo = import.meta.env.DEV && !hosted;
const tokenSchema = z.object({ access_token: z.string() });
const Context = createContext<{
  token: string;
  ready: boolean;
  expired: boolean;
  restoreFailed: boolean;
  restore: () => void;
  login: (account: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  expire: () => void;
} | null>(null);
export function useSession() {
  const s = useContext(Context);
  if (!s) throw Error("Session provider required");
  return s;
}
export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(""),
    [ready, setReady] = useState(false),
    [expired, setExpired] = useState(false),
    [restoreFailed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, networkMode: "always" } },
      }),
  );
  const change = useCallback(
    (value: string) => {
      cache.clear();
      setToken(value);
      setReady(true);
    },
    [cache],
  );
  useEffect(() => {
    let active = true;
    setFailed(false);
    if (hosted) {
      const { data } = hosted.auth.onAuthStateChange((_, s) => {
        if (active) change(s?.access_token ?? "");
      });
      return () => {
        active = false;
        data.subscription.unsubscribe();
      };
    }
    if (localDemo)
      request("/auth/demo/session", tokenSchema, undefined, {})
        .then((v) => {
          if (active) change(v.access_token);
        })
        .catch((e) => {
          if (active) {
            if (!(e instanceof ApiError && e.status === 401)) setFailed(true);
            change("");
          }
        });
    else change("");
    return () => {
      active = false;
    };
  }, [change, attempt]);
  async function login(account: string, password: string) {
    let value: string;
    if (hosted) {
      const { data, error } = await hosted.auth.signInWithPassword({
        email: account,
        password,
      });
      if (error || !data.session) throw new ApiError(error?.status ?? 401);
      value = data.session.access_token;
    } else if (localDemo) {
      value = (
        await request("/auth/demo", tokenSchema, undefined, {
          account,
          password,
        })
      ).access_token;
    } else throw new ApiError(503);
    setExpired(false);
    change(value);
  }
  async function logout() {
    if (hosted) {
      const { error } = await hosted.auth.signOut({ scope: "local" });
      if (error) throw error;
    } else if (localDemo)
      await request(
        "/auth/demo/logout",
        z.object({ signed_out: z.literal(true) }),
        undefined,
        {},
      );
    setExpired(false);
    change("");
  }
  const expire = useCallback(() => {
    setExpired(true);
    change("");
  }, [change]);
  return (
    <Context.Provider
      value={{
        token,
        ready,
        expired,
        restoreFailed,
        restore: () => {
          setReady(false);
          setAttempt((n) => n + 1);
        },
        login,
        logout,
        expire,
      }}
    >
      <QueryClientProvider client={cache}>{children}</QueryClientProvider>
    </Context.Provider>
  );
}
