// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Empty,
  ErrorState,
  Field,
  Input,
  Language,
  NumericInput,
  Select,
  Skeleton,
  Toast,
} from "./ui";
import { Permission } from "../layout/Workspace";
import i18n, { resources, formatINR, formatDate } from "../locales";
import { Login } from "../auth/Login";
import { MemoryRouter } from "react-router-dom";
import * as session from "../auth/session";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  void i18n.changeLanguage("en");
});
it("disables busy and explicitly disabled actions", () => {
  const fn = vi.fn();
  const r = render(
    <Button busy onClick={fn}>
      Save
    </Button>,
  );
  screen.getByRole("button").click();
  expect(fn).not.toHaveBeenCalled();
  r.rerender(
    <Button disabled onClick={fn}>
      Save
    </Button>,
  );
  expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
});
it("binds localized required errors to both login fields", async () => {
  vi.spyOn(session, "useSession").mockReturnValue({
    token: "",
    ready: true,
    expired: false,
    restoreFailed: false,
    restore: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    expire: vi.fn(),
  });
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findAllByText("This field is required.");
  expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe(
    "true",
  );
});
it("persists Hindi and covers every English translation key", async () => {
  render(<Language />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "hi" } });
  expect(document.documentElement.lang).toBe("hi");
  expect(localStorage.getItem("gramsetu.language")).toBe("hi");
  for (const ns of Object.keys(resources.en) as (keyof typeof resources.en)[])
    expect(Object.keys(resources.hi[ns]).sort()).toEqual(
      Object.keys(resources.en[ns]).sort(),
    );
  expect(formatINR(100)).toContain("1");
  expect(formatDate(new Date(0))).toBeTruthy();
});
it("omits the protected subtree for unrelated roles", () => {
  render(
    <Permission role="admin" allowed="coordinator">
      <b>private</b>
    </Permission>,
  );
  expect(screen.queryByText("private")).toBeNull();
});
it("announces loading, empty and error states", () => {
  const r = render(<Skeleton />);
  expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
  r.rerender(<Empty>No records</Empty>);
  expect(screen.getByRole("status").textContent).toContain("No records");
  const fn = vi.fn();
  r.rerender(<ErrorState onRetry={fn} />);
  fireEvent.click(screen.getByRole("button"));
  expect(fn).toHaveBeenCalledOnce();
  expect(screen.getByRole("alert")).toBeTruthy();
});
it("renders the same row into a table and mobile list", () => {
  render(
    <DataTable
      caption="Registry"
      columns={["Name"]}
      rows={[{ id: "test", cells: ["Grower"] }]}
    />,
  );
  expect(screen.getByRole("table").textContent).toContain("Grower");
  expect(screen.getByRole("list").textContent).toContain("Grower");
});
it("exposes native control types and form associations in fixtures", () => {
  render(
    <>
      <Field id="test" label="Weight">
        <NumericInput id="test" />
      </Field>
      <Input aria-label="Name" />
      <Select aria-label="Scope" />
      <Checkbox aria-label="Approved" />
      <Toast>Saved</Toast>
      <ConfirmDialog
        title="Review"
        open={false}
        onClose={() => {}}
        onConfirm={() => {}}
      >
        Continue?
      </ConfirmDialog>
    </>,
  );
  expect(screen.getByLabelText("Weight").tagName).toBe("INPUT");
  expect(screen.getByRole("checkbox")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("Saved");
});

it("clears private query data when a session ends", async () => {
  const { useQueryClient } = await import("@tanstack/react-query");
  const { waitFor } = await import("@testing-library/react");
  const api = await import("../api");
  vi.spyOn(api, "request")
    .mockResolvedValueOnce({ access_token: "synthetic-session" })
    .mockResolvedValueOnce({ signed_out: true });
  function Fixture() {
    const s = session.useSession(),
      cache = useQueryClient();
    return (
      <>
        <span>
          {s.ready ? (s.token ? "signed in" : "signed out") : "loading"}
        </span>
        <button
          onClick={() => {
            cache.setQueryData(["farmers", "synthetic"], ["private"]);
            void s.logout();
          }}
        >
          end
        </button>
        <output>
          {cache.getQueryData(["farmers", "synthetic"]) ? "cached" : "empty"}
        </output>
      </>
    );
  }
  render(
    <session.SessionProvider>
      <Fixture />
    </session.SessionProvider>,
  );
  await screen.findByText("signed in");
  fireEvent.click(screen.getByText("end"));
  await waitFor(() => expect(screen.getByText("signed out")).toBeTruthy());
  expect(screen.getByText("empty")).toBeTruthy();
});
