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
    for (const auf of await page.locator("details.mehr > summary").all()) await auf.click();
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
  await expect(page.locator("#ergebnis h2").first()).toHaveText("Liebigstraße");
  await expect(page.locator("#ergebnis h2").first()).toBeFocused();
  await expect(page.locator(".person").first()).toBeVisible();
  expect(page.url()).toContain("#strasse=liebigstrasse");
  await page.reload();
  await expect(page.locator("#ergebnis h2").first()).toHaveText("Liebigstraße");
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test("führt vom Stadtteil zur Straße und vom Namen zur Person", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("Höchst");
  await page.getByRole("option", { name: /^Höchst.*Frankfurt/ }).first().click();
  await expect(page.locator("#ergebnis h2").first()).toHaveText("Höchst");
  await page.locator(".strassen button").first().click();
  await expect(page.locator(".haus").first()).toBeVisible();
  const name = await page.locator(".person h4").last().textContent();
  await page.getByRole("combobox").fill(name);
  await page.getByRole("option").filter({ hasText: name }).first().click();
  await expect(page.locator(".gesucht h4")).toHaveText(name);
  await expect(page.locator(".gesucht details")).toHaveAttribute("open", "");
});

test("sagt ehrlich, wenn nichts verzeichnet ist", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("Xylophonallee");
  await page.keyboard.press("Enter");
  await expect(page.locator("#ergebnis")).toContainText("Das heißt nicht, dass dort niemand verfolgt wurde");
  // Von dort geht es weiter.
  await expect(page.locator("#ergebnis").getByRole("button", { name: "In meiner Nähe suchen" })).toBeVisible();
  await page.locator("#ergebnis .strassen button").first().click();
  await expect(page.locator("#ergebnis .summe")).toContainText("Wählen Sie eine Straße");
});

test("verliert keine Eingabe, während die Daten noch laden", async ({ page }) => {
  let los;
  const warten = new Promise(weiter => { los = weiter; });
  await page.route("**/daten/*.json", async route => { await warten; await route.continue(); });
  await page.goto("/");
  await page.getByRole("combobox").fill("Winsstraße");
  await page.keyboard.press("Enter");
  los();
  await expect(page.locator("#ergebnis h2").first()).toHaveText("Winsstraße");
  await expect(page.locator(".person").first()).toBeVisible();
});

test("übernimmt eine Stadtwahl, während die Daten noch laden", async ({ page }) => {
  let los;
  const warten = new Promise(weiter => { los = weiter; });
  await page.route("**/daten/personen.json", async route => { await warten; await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "Bremen", exact: true }).click();
  los();
  await expect(page.locator("#ganz")).toHaveText("Ganz Bremen");
  await expect(page.getByRole("heading", { name: "Bremen nach Stadtteil" })).toBeVisible();
});

test("findet ohne Stadtwahl eine Straße in einer anderen Stadt", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox").fill("Winsstraße");
  await page.keyboard.press("Enter");
  await expect(page.locator("#ergebnis h2").first()).toHaveText("Winsstraße");
  await expect(page.getByRole("button", { name: "Berlin", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(page.url()).toContain("stadt=berlin");
  // Lebensweg auf Fingertipp
  const erste = page.locator(".person").first();
  await expect(erste.locator("summary")).toContainText("Jahren deportiert");
  await erste.locator("summary").click();
  await expect(erste.getByRole("link")).toBeVisible();
});

test("zeigt, was am heutigen Tag geschah", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-03-01T10:00:00+01:00"));
  await page.goto("/?stadt=berlin");
  await expect(page.locator(".heute h2")).toHaveText("Heute vor 84 Jahren");
  await expect(page.locator(".heute li")).toHaveCount(3);
  const name = await page.locator(".heute li button").first().textContent();
  await page.locator(".heute li button").first().click();
  await expect(page.locator(".gesucht h4")).toHaveText(name);
});

test("der Verweis auf die Akte öffnet den Abschnitt", async ({ page }) => {
  await page.goto("/#strasse=liebigstrasse");
  await page.getByRole("link", { name: /Entschädigungsakte/ }).click();
  await expect(page.locator("#schritte")).toBeVisible();
});

test("zeigt Adressen in der Nähe", async ({ page, context, browserName }) => {
  test.skip(browserName === "webkit", "Standortfreigabe hier nur in Chromium geprüft");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 50.1205, longitude: 8.664 });
  await page.goto("/");
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis h2").first()).toHaveText("In Ihrer Nähe");
  await expect(page.locator(".haus").first()).toBeVisible();
  await context.setGeolocation({ latitude: 52.52, longitude: 13.4 });
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis")).toContainText("In Ihrer Nähe");
  await expect(page.getByRole("button", { name: "Berlin", exact: true })).toHaveAttribute("aria-pressed", "true");
  await context.setGeolocation({ latitude: 48.14, longitude: 11.58 });
  await page.getByRole("button", { name: "In meiner Nähe" }).click();
  await expect(page.locator("#ergebnis")).toContainText("umfasst Frankfurt, Berlin, Hamburg, Köln und Bremen");
});

for (const [stadt, strasse, archiv] of [["Berlin", "Helmstedter Straße", "Landesarchiv Berlin"], ["Hamburg", "Bornstraße", "Staatsarchiv Hamburg"], ["Köln", "Görresstraße", "Duisburg"], ["Bremen", "Charlottenstraße", "Staatsarchiv Bremen"]]) {
  test(`wechselt nach ${stadt}`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("group", { name: "Stadt wählen" }).getByRole("button", { name: stadt }).click();
    await expect(page.locator("#ganz")).toHaveText(`Ganz ${stadt}`);
    await expect(page.locator("#schritte")).toContainText(archiv);
    await expect(page.locator("#schritte")).not.toContainText("{");
    await page.getByRole("combobox").fill(strasse);
    await page.keyboard.press("Enter");
    await expect(page.locator("#ergebnis h2").first()).toContainText(strasse);
    await expect(page.locator(".person").first()).toBeVisible();
    await page.reload();
    await expect(page.locator("#ergebnis h2").first()).toContainText(strasse);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => v.id)).toEqual([]);
  });
}
