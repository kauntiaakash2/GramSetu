// Run with both local servers running and a demo database already seeded.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
const root = fileURLToPath(new URL("../../", import.meta.url));
const password = execFileSync(
  resolve(root, ".venv/bin/python"),
  ["-m", "app.seed", "--password-for", "coordinator"],
  {
    cwd: root,
    env: { ...process.env, PYTHONPATH: "backend" },
    encoding: "utf8",
  },
).trim();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5173");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Demo account").fill("coordinator");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Coordinator workspace" }),
  ).toBeVisible();
  await expect(
    page.getByRole("definition").filter({ hasText: "Coordinator" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  console.log("Verified protected route, database-backed login and logout.");
} finally {
  await browser.close();
}
