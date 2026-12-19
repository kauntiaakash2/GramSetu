import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import i18n from "./locales";
import { SessionProvider, useSession } from "./auth/session";
import { Login } from "./auth/Login";
import { ProtectedRoute } from "./layout/Workspace";
import { ErrorState, Skeleton } from "./components/ui";
import "./style.css";
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main>
        <ErrorState
          message={i18n.t("errors:failure")}
          onRetry={() => window.location.reload()}
        />
      </main>
    ) : (
      this.props.children
    );
  }
}
function App() {
  const s = useSession();
  if (!s.ready)
    return (
      <main className="standalone">
        <Skeleton />
      </main>
    );
  if (s.restoreFailed)
    return (
      <main className="standalone">
        <ErrorState onRetry={s.restore} />
      </main>
    );
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="*" element={<ProtectedRoute />} />
    </Routes>
  );
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <SessionProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </SessionProvider>
  </Boundary>,
);
