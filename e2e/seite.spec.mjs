import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Allgemeine Prüfungen, gelten für jede Themenseite.
for (const farbe of ["light", "dark"]) {
  test(`ist barrierefrei und zeigt keine Fehler (${farbe})`, async ({ page }) => {
    const fehler = [];
    page.on("console", m => m.type() === "error" && fehler.push(m.text()));
    page.on("pageerror", e => fehler.push(e.message));
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html[data-bereit]")).toBeAttached();
    for (const auf of await page.locator("details > summary").all()) await auf.click();
    // Vor axe prüfen: Testwerkzeuge fügen eigene Stile ein, die die Inhaltsrichtlinie in WebKit meldet.
    expect(fehler).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(" | ")}`)).toEqual([]);
  });

  test(`legt ein Bild ab (${farbe})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html[data-bereit]")).toBeAttached();
    await page.screenshot({ path: `bilder/${info.project.name}-${farbe}.png`, fullPage: true });
  });
}

test("passt auf 320 Pixel Breite", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.locator("html[data-bereit]")).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("sendet nichts nach außen", async ({ page }) => {
  const fremd = [];
  page.on("request", r => new URL(r.url()).origin !== "http://localhost:8123" && fremd.push(r.url()));
  await page.goto("/");
  await expect(page.locator("html[data-bereit]")).toBeAttached();
  expect(fremd).toEqual([]);
});

test("führt von der Straße zu den Menschen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("liebigstr");
  await expect(page.getByRole("option").first()).toContainText("Liebigstraße");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator("#ergebnis h2")).toHaveText("Liebigstraße");
  await expect(page.locator("#ergebnis h2")).toBeFocused();
  await expect(page.locator(".person").first()).toBeVisible();
  expect(page.url()).toContain("#strasse=liebigstrasse");
  await page.reload();
  await expect(page.locator("#ergebnis h2")).toHaveText("Liebigstraße");
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test("führt vom Stadtteil zur Straße und vom Namen zur Person", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Höchst" }).click();
  await expect(page.locator("#ergebnis h2")).toHaveText("Höchst");
  await page.locator(".strassen button").first().click();
  await expect(page.locator(".haus").first()).toBeVisible();
  const name = await page.locator(".person h4").last().textContent();
  await page.getByRole("combobox").fill(name);
  await page.getByRole("option").filter({ hasText: name }).first().click();
  await expect(page.locator(".gesucht h4")).toHaveText(name);
});

test("sagt ehrlich, wenn nichts verzeichnet ist", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("Xylophonallee");
  await page.keyboard.press("Enter");
  await expect(page.locator("#ergebnis")).toContainText("Das heißt nicht, dass dort niemand verfolgt wurde");
});

test("zeigt Adressen in der Nähe", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "Standortfreigabe hier nur in Chromium geprüft");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 50.1205, longitude: 8.664 });
  await page.goto("/");
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis h2")).toHaveText("In Ihrer Nähe");
  await expect(page.locator(".haus").first()).toBeVisible();
  await context.setGeolocation({ latitude: 52.52, longitude: 13.4 });
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis")).toContainText("In Ihrer Nähe");
  await expect(page.getByRole("button", { name: /^Berlin/ })).toHaveAttribute("aria-pressed", "true");
  await context.setGeolocation({ latitude: 48.14, longitude: 11.58 });
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis")).toContainText("umfasst Frankfurt, Berlin, Hamburg und Köln");
});

for (const [stadt, strasse, archiv] of [["Berlin", "Helmstedter Straße", "Landesarchiv Berlin"], ["Hamburg", "Bornstraße", "Staatsarchiv Hamburg"], ["Köln", "Görresstraße", "Duisburg"]]) {
  test(`wechselt nach ${stadt}`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("group", { name: "Stadt wählen" }).getByRole("button", { name: stadt }).click();
    await expect(page.locator("#ganz")).toHaveText(`Ganz ${stadt}`);
    await expect(page.locator("#schritte")).toContainText(archiv);
    await expect(page.locator("#schritte")).not.toContainText("{");
    await page.getByRole("combobox").fill(strasse);
    await page.keyboard.press("Enter");
    await expect(page.locator("#ergebnis h2")).toContainText(strasse);
    await expect(page.locator(".person").first()).toBeVisible();
    await page.reload();
    await expect(page.locator("#ergebnis h2")).toContainText(strasse);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => v.id)).toEqual([]);
  });
}
