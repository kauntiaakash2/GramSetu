import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { resolve } from "node:path";
const root = fileURLToPath(new URL("../../", import.meta.url)),
  out = resolve(
    root,
    process.env.GRAMSETU_ORDER_SCREENSHOT_DIR ?? "docs/artifacts/phase03",
  ),
  base = process.env.GRAMSETU_UI_URL ?? "http://127.0.0.1:5173";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const button = (name) => page.getByRole("button", { name, exact: true });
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
  await page.getByLabel("Demo account").fill(name);
  await page.getByLabel("Password", { exact: true }).fill(pw);
  await button("Sign in").click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
}
async function logout() {
  await button("Open account menu").click();
  await button("Sign out").click();
  await expect(page).toHaveURL(/\/login$/);
}
async function capture(name) {
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [360, 800],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflow " + width,
    ).toBe(true);
    if (width === 390 && name === "allocation-hindi") {
      await page
        .getByRole("heading", { name: "किसान आवंटन", exact: true })
        .scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(out, "allocation-mobile-hi.png") });
    }
    if (width === 390 && name === "review")
      await page.screenshot({ path: resolve(out, "mobile-review.png") });
  }
  await page.addScriptTag({
    path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  });
  const violations = await page.evaluate(async () =>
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
  expect(violations, name).toEqual([]);
  await page.screenshot({ path: resolve(out, name + ".png"), fullPage: true });
}
const date = (days) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
async function submit(captureForm) {
  await page.goto(base + "/orders/new");
  await page.getByLabel("Supplier FPO").selectOption({ index: 1 });
  await page.getByLabel("Commodity").selectOption({ index: 1 });
  await page.getByLabel("Quality grade").selectOption("A");
  for (const [name, value] of [
    ["Quantity (kg)", "500"],
    ["Unit price (₹/kg)", "20"],
    ["Delivery destination", "Synthetic institutional receiving dock"],
    ["Delivery date", date(10)],
    ["Payment due date", date(17)],
  ])
    await page.getByLabel(name, { exact: true }).fill(value);
  await expect(page.getByText(/Proposed gross value/)).toContainText(
    "10,000.00",
  );
  if (captureForm) await capture("buyer-form");
  const result = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/orders") && r.request().method() === "POST",
  );
  await button("Submit request").click();
  const response = await result;
  expect(response.status()).toBe(201);
  const order = await response.json();
  expect([
    order.requested_g,
    order.price_paise_per_kg,
    order.gross_paise,
  ]).toEqual([500000, 2000, 1000000]);
  await expect(
    page.getByRole("heading", { name: order.reference, exact: true }),
  ).toBeVisible();
  return { ...order, apiURL: response.url() };
}
try {
  await page.goto(base);
  await login("buyer", "Buyer workspace");
  const order = await submit(true);
  const path = base + "/orders/" + order.id;
  await expect(button("Confirm order")).toHaveCount(0);
  const denial = await page.evaluate(async ({ id, apiURL }) => {
    const session = await fetch(
      apiURL.replace(/orders$/, "auth/demo/session"),
      { method: "POST", credentials: "include" },
    );
    const { access_token } = await session.json();
    const result = await fetch(apiURL + "/" + id + "/confirm", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + access_token,
        "Idempotency-Key": crypto.randomUUID(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expected_version: 1, terms_version: 1 }),
    });
    return result.status;
  }, order);
  expect(denial).toBe(403);
  await page.goto(base + "/orders");
  await expect(page.getByRole("link", { name: order.reference })).toBeVisible();
  await capture("buyer-list");
  await logout();
  await login("coordinator", "Coordinator workspace");
  await page.goto(base + "/orders");
  await page.getByLabel("Order status").selectOption("REQUESTED");
  await page.getByRole("link", { name: order.reference }).click();
  await expect(
    page.getByText("Request submitted", { exact: true }),
  ).toBeVisible();
  await capture("review");
  await button("Confirm order").click();
  await expect(page.getByRole("dialog")).toContainText("commercial commitment");
  await button("Record decision").click();
  await expect(
    page.getByText("Ready for farmer allocation in Phase 04."),
  ).toBeVisible();
  await capture("confirmed");
  if (process.env.GRAMSETU_ALLOCATION_CHECK === "1") {
    const { verifyAllocation } = await import("./allocation.mjs");
    await verifyAllocation({ page, button, capture, login, logout, path });
  }

  await logout();
  await login("buyer", "Buyer workspace");
  await page.goto(path);
  await page.reload();
  await expect(
    page.getByText("Terms confirmed", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("₹10,000.00", { exact: true })).toBeVisible();
  await page.getByLabel("Language").selectOption("hi");
  await expect(
    page.getByRole("heading", { name: "व्यापार की शर्तें" }),
  ).toBeVisible();
  await capture("hindi-order");
  await page.getByLabel("भाषा").selectOption("en");
  await submit(false);
  await button("Cancel order").click();
  await page
    .getByLabel("Reason", { exact: true })
    .fill("Synthetic receiving date changed");
  await button("Record decision").click();
  await expect(
    page.getByText("Order cancelled", { exact: true }),
  ).toBeVisible();
  await logout();
  await login("coordinator-b", "Coordinator workspace");
  const denied = page.waitForResponse((r) =>
    r.url().endsWith("/api/v1/orders/" + order.id),
  );
  await page.goto(path);
  expect((await denied).status()).toBe(404);
  await expect(page.getByRole("alert")).toContainText("Your membership");
  await expect(
    page.getByRole("heading", { name: order.reference }),
  ).toHaveCount(0);
  console.log(
    "Golden two-account workflow, persisted confirmation, cancellation, tenant isolation and responsive Hindi screens passed.",
  );
} finally {
  await b.close();
}
