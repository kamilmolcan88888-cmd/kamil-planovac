import { expect, test, type Page } from "@playwright/test";

// Main flow in Slovak (default locale, no URL prefix): register → company → timer → manual entry → views.
const email = `e2e-${Date.now()}@example.com`;
const password = "Stavba-2026!";

async function register(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Meno a priezvisko").fill("Test Elektrikár");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Heslo").fill(password);
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(page).toHaveURL(/\/app$/);
}

test.describe.configure({ mode: "serial" });

test("protected pages redirect to login", async ({ page }) => {
  await page.goto("/app/entries");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Prihlásenie" })).toBeVisible();
});

test("register, add company with site, run the timer, add a manual entry", async ({ page }) => {
  await register(page);
  await expect(page.getByText("Začni pridaním firmy")).toBeVisible();

  // Company
  await page.getByRole("link", { name: "Pridať firmu" }).click();
  await page.getByLabel("Názov firmy").fill("Elektro Müller GmbH");
  await page.getByLabel("Hodinová sadzba").fill("30");
  await page.getByLabel("Nadčas po (hodín denne)").fill("8");
  await page.getByLabel("Nadčas %").fill("25");
  await page.getByRole("button", { name: "Uložiť firmu" }).click();
  await expect(page.getByRole("heading", { name: "Elektro Müller GmbH" })).toBeVisible();

  // Site
  await page.getByRole("button", { name: "Pridať stavbu" }).click();
  await page.getByLabel("Názov stavby").fill("Werk Ingolstadt");
  await page.getByRole("button", { name: "Pridať stavbu" }).click();
  await expect(page.getByText("Werk Ingolstadt")).toBeVisible();

  // Timer: start and stop
  await page.getByRole("navigation", { name: "Hlavná navigácia" }).last().getByRole("link", { name: "Časovač" }).click();
  await page.getByLabel("Stavba").selectOption({ label: "Werk Ingolstadt" });
  await page.getByRole("button", { name: "ŠTART" }).click();
  await expect(page.getByText("Beží", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "STOP" }).click();
  await expect(page.getByRole("button", { name: "ŠTART" })).toBeVisible();
  await expect(page.getByText("Elektro Müller GmbH · Werk Ingolstadt").first()).toBeVisible();

  // Manual entry on a fixed Monday: 06:00–17:00, 60 min break = 10 h (8 regular + 2 overtime)
  await page.goto("/app/entries/new?date=2026-11-30");
  await page.getByLabel("Začiatok").fill("2026-11-30T06:00");
  await page.getByLabel("Koniec", { exact: true }).fill("2026-11-30T17:00");
  await page.getByRole("button", { name: "60", exact: true }).click();
  await page.getByLabel("Poznámka").fill("Rozvádzač RH1");
  await page.getByRole("button", { name: "Uložiť" }).click();
  await expect(page).toHaveURL(/view=day&from=2026-11-30/);
  await expect(page.getByText("Rozvádzač RH1")).toBeVisible();

  // Week view: totals with overtime and earnings (8 h × 30 € + 2 h × 37.50 € = 315 €)
  await page.goto("/app/entries?view=week&from=2026-11-30");
  await expect(page.getByText("nadčasy 2:00 h")).toBeVisible();
  await expect(page.getByText(/zárobok 315,00\s€/)).toBeVisible();
});

test("validation: end before start shows an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Heslo").fill(password);
  await page.getByRole("button", { name: "Prihlásiť sa" }).last().click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/entries/new?date=2026-12-01");
  await page.getByLabel("Začiatok").fill("2026-12-01T10:00");
  await page.getByLabel("Koniec", { exact: true }).fill("2026-12-01T09:00");
  await page.getByRole("button", { name: "Uložiť" }).click();
  await expect(page.getByText("Koniec musí byť po začiatku.")).toBeVisible();
  // Typed values survive the failed submit
  await expect(page.getByLabel("Začiatok")).toHaveValue("2026-12-01T10:00");
});

test("wrong password is rejected", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Heslo").fill("wrong-password");
  await page.getByRole("button", { name: "Prihlásiť sa" }).last().click();
  await expect(page.getByText("Nesprávny e-mail alebo heslo.")).toBeVisible();
});

test("language switch and dark mode", async ({ page }) => {
  await page.goto("/de");
  await expect(page.getByRole("link", { name: "Anmelden" })).toBeVisible();
  await page.goto("/en/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});
