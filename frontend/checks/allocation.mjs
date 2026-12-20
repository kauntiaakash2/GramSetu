// Run against the seeded demo FPO with its five grade A lots available.
import { expect } from "@playwright/test";
export async function verifyAllocation({
  page,
  button,
  capture,
  login,
  logout,
  path,
}) {
  const mutation = async (label, endpoint) => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith(endpoint) &&
        ["POST", "PUT"].includes(r.request().method()),
    );
    await button(label).click();
    const r = await response;
    expect(r.status(), await r.text()).toBe(200);
    return r.json();
  };
  await button("Use proportional proposal").click();
  await expect(page.getByText(/Committed \/ requested/)).toContainText(
    "0 / 500",
  );
  await mutation("Save commitments", "/commitments");
  await expect(page.getByText(/Committed \/ requested/)).toContainText(
    "500 / 500",
  );
  for (const [category, value] of [
    ["Transport", "1000"],
    ["Other", "500"],
  ])
    await page
      .getByRole("group", { name: category, exact: true })
      .getByLabel("Farmer", { exact: true })
      .fill(value);
  await page.getByLabel("Include a local trader quotation").check();
  await page.getByLabel("Trader price (₹/kg)").fill("16");
  await page.getByLabel("Trader payment terms").fill("At collection");
  for (const [rejected, net] of [
    ["25", 800000],
    ["50", 750000],
    ["450", -50000],
    ["0", 850000],
  ]) {
    await page.getByLabel("Expected rejection (kg)").fill(rejected);
    const preview = await mutation("Calculate scenario", "/estimate/preview");
    expect(preview.net_paise).toBe(net);
  }
  const saved = await mutation("Save estimate", "/estimate");
  expect(
    saved.result.entitlements
      .map((r) => r.entitlement_paise)
      .sort((a, b) => a - b),
  ).toEqual([85000, 136000, 170000, 204000, 255000]);
  await expect(page.getByText("₹8,500.00", { exact: true })).toBeVisible();
  await capture("allocation-economics");
  await mutation("Finalize allocation", "/commitments");
  await page.reload();
  await expect(
    page.getByText("Allocated", { exact: true }).first(),
  ).toBeVisible();
  await page.getByLabel("Language").selectOption("hi");
  await capture("allocation-hindi");
  await page.getByLabel("भाषा").selectOption("en");
  await logout();
  await login("buyer", "Buyer workspace");
  await page.goto(path);
  await expect(page.getByText(/Committed \/ requested/)).toContainText(
    "500 / 500",
  );
  await expect(button("Finalize allocation")).toHaveCount(0);
  await expect(page.getByText("Provisional farmer entitlements")).toHaveCount(
    0,
  );
  await logout();
  await login("coordinator", "Coordinator workspace");
  await page.goto(path);
  await button("Release all commitments").click();
  await page.getByRole("dialog").getByRole("button").last().click();
  await expect(page.getByText(/Committed \/ requested/)).toContainText(
    "0 / 500",
  );
}
