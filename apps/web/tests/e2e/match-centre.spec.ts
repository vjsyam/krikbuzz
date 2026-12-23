import { test, expect } from "@playwright/test";

test("renders Krikbuzz Live match centre shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Krikbuzz Live/i })).toBeVisible();
  await expect(page.getByText(/Ball-by-Ball Live Feed/i)).toBeVisible();
  await expect(page.getByText(/Over Prediction/i)).toBeVisible();
  await expect(page.getByText(/Fan Chat/i)).toBeVisible();
  await expect(page.getByText(/Ask the Match/i)).toBeVisible();
});
