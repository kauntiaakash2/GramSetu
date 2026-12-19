// Local synthetic accounts only. All successful data requests reach the native API.
import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const root = fileURLToPath(new URL("../../", import.meta.url));
const out = resolve(
  root,
  process.env.GRAMSETU_SCREENSHOT_DIR ?? "docs/artifacts/phase02",
);
mkdirSync(out, { recursive: true });
const req = createRequire(import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "en-IN",
});
const p = await context.newPage(),
  base = "http://127.0.0.1:5173";
p.setDefaultTimeout(15000);
expect.configure({ timeout: 15000 });
const requests = [];
p.on("request", (r) => {
  if (r.url().includes("/farmers?")) requests.push(r.url());
});
const sizes = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
async function axe(label) {
  await p.addScriptTag({ path: req.resolve("axe-core/axe.min.js") });
  const issues = await p.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
        },
      })
    ).violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
  );
  expect(issues, label).toEqual([]);
}
async function layout(label) {
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      label + " overflow " + width,
    ).toBe(true);
    if (
      (width === 390 || width === 1440) &&
      !["admin", "settings"].includes(label)
    )
      await p.screenshot({
        path: resolve(out, label + "-" + width + ".png"),
        fullPage: false,
      });
    if (width < 768 && label !== "login") {
      const nav = p.getByRole("navigation", {
        name: "Mobile navigation",
        exact: true,
      });
      await expect(nav).toBeVisible();
      for (const el of await nav.locator("a,button").all()) {
        const rect = await el.boundingBox();
        expect(rect.width).toBeGreaterThanOrEqual(48);
        expect(rect.height).toBeGreaterThanOrEqual(48);
      }
      await p.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      const mainEnd = await p
        .locator("main")
        .evaluate((el) => el.lastElementChild.getBoundingClientRect().bottom);
      const navTop = await nav.evaluate((el) => el.getBoundingClientRect().top);
      expect(mainEnd).toBeLessThanOrEqual(navTop + 1);
      await p.evaluate(() => window.scrollTo(0, 0));
    }
  }
  await axe(label);
}
async function login(name, title) {
  const pw = execFileSync(
    resolve(root, ".venv/bin/python"),
    ["-m", "app.seed", "--password-for", name],
    {
      cwd: root,
      env: { ...process.env, PYTHONPATH: "backend" },
      encoding: "utf8",
    },
  ).trim();
  await p.getByLabel("Demo account").fill(name);
  await p.getByLabel("Password", { exact: true }).fill(pw);
  await p.getByLabel("Password", { exact: true }).press("Enter");
  await expect(
    p.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible({ timeout: 15000 });
}
async function logout() {
  await p.getByRole("button", { name: "Open account menu" }).click();
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(p).toHaveURL(/\/login$/);
}
try {
  await p.goto(base);
  await expect(p.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await layout("login");
  await login("coordinator", "Coordinator workspace");
  await layout("coordinator");
  await p.getByRole("link", { name: "Open registry" }).click();
  await expect(p.getByRole("table")).toContainText("Synthetic grower");
  await layout("registry");
  await p.getByRole("searchbox").fill("no matching record");
  await expect(p.getByText("No matching farmers on this page.")).toBeVisible();
  await p.getByRole("searchbox").fill("");
  await p.getByLabel("Language").selectOption("hi");
  await p.reload();
  await expect(p.getByRole("heading", { name: "किसान रजिस्टर" })).toBeVisible();
  await p.setViewportSize({ width: 360, height: 800 });
  await expect(p.getByRole("list", { name: "पंजीकृत किसान" })).toContainText(
    "Synthetic grower",
  );
  await p.screenshot({
    path: resolve(out, "registry-hi-360.png"),
    fullPage: false,
  });
  await axe("Hindi registry");
  await p.getByLabel("भाषा").selectOption("en");
  await p.getByRole("button", { name: "More", exact: true }).click();
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Tab");
  expect(
    await p.evaluate(() => !!document.activeElement.closest("dialog")),
  ).toBe(true);
  await p.keyboard.press("Escape");
  await expect(p.getByRole("dialog")).toBeHidden();
  await expect(
    p.getByRole("button", { name: "More", exact: true }),
  ).toBeFocused();
  await p.evaluate(() => (document.body.style.zoom = "2"));
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "zoom overflow",
  ).toBe(true);
  await p.evaluate(() => (document.body.style.zoom = "1"));
  let received;
  const started = new Promise((r) => (received = r));
  let release;
  const pending = new Promise((r) => (release = r));
  await p.route("**/farmers?*", async (route) => {
    received();
    await pending;
    await route.abort("failed");
  });
  await p.reload();
  await started;
  await expect(p.getByText("Loading…", { exact: true })).toBeVisible();
  release();
  await expect(p.getByRole("alert")).toContainText("Unable to load");
  await p.unroute("**/farmers?*");
  await p.getByRole("button", { name: "Try again" }).click();
  await expect(
    p.getByRole("list", { name: "Registered farmers" }),
  ).toContainText("Synthetic grower");
  await logout();
  let before = requests.length;
  await login("buyer", "Buyer workspace");
  await layout("buyer");
  await p.goto(base + "/farmers");
  await expect(
    p.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  expect(requests.length).toBe(before);
  await expect(p.getByText(/Synthetic grower/)).toHaveCount(0);
  await logout();
  before = requests.length;
  await login("admin", "Administrator workspace");
  await layout("admin");
  await p.goto(base + "/settings");
  await expect(
    p.getByRole("heading", { name: "Account settings" }),
  ).toBeVisible();
  await layout("settings");
  await p.goto(base + "/coordinator");
  await expect(
    p.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await p.goto(base + "/farmers");
  await expect(
    p.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  expect(requests.length).toBe(before);
  await p.goto(base + "/unknown");
  await expect(
    p.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  // Corrupt only this synthetic browser's cookie. Restoration must reject it.
  await context.addCookies([
    {
      name: "gramsetu_local",
      value: "invalid",
      domain: "127.0.0.1",
      path: "/api/v1/auth/demo",
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  await p.reload();
  await expect(p.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await login("coordinator-b", "Coordinator workspace");
  await p.getByRole("link", { name: "Open registry" }).click();
  await expect(p.getByRole("table")).toContainText("Synthetic grower 6");
  await expect(p.getByRole("table")).not.toContainText("Synthetic grower 1");
  console.log(
    "All role, session, registry, language, viewport, keyboard, network-failure and axe checks passed.",
  );
} finally {
  await browser.close();
}
