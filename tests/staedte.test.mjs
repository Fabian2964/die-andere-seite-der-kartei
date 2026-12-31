import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { STAEDTE } from "../docs/staedte.js";
import { baueVerzeichnis } from "../docs/suche.js";
import { gleicheAb } from "../werkzeug/abgleich.mjs";
import { deportation, liesInschrift } from "../werkzeug/inschrift.mjs";
import { liesBerlin, liesBremen, liesHamburg, liesKoeln } from "../werkzeug/listen.mjs";
import { aufbereitet, deportationen } from "../werkzeug/staedte.mjs";

// Alle Personen und Adressen in diesen Tests sind Platzhalter, keine echten Schicksale.
test("zerlegt Inschriften, ohne den Wortlaut zu ändern", () => {
  assert.deepEqual(liesInschrift("HIER WOHNTE ANNA BEISPIEL GEB. MUSTER JG. 1880 DEPORTIERT 1.3.1943 ERMORDET IN AUSCHWITZ", "Anna Beispiel"),
    { geb: "1880", zeilen: ["geb. Muster", "Jg. 1880", "Deportiert 1.3.1943", "Ermordet in Auschwitz"], tod: true });
  assert.deepEqual(liesInschrift("Hier wohnte Bodo Beispiel Jg. 1890 gedemütigt/entrechtet Flucht in den Tod 2.2.1942", "Bodo Beispiel").zeilen, ["Jg. 1890", "Gedemütigt/entrechtet", "Flucht in den Tod 2.2.1942"]);
  assert.deepEqual(liesInschrift("HIER WOHNTE CARL BEISPIEL VERFOLGT EMIGRIERT 1939 ENGLAND ÜBERLEBT", "Carl Beispiel"), { geb: null, zeilen: ["Verfolgt", "Emigriert 1939 England", "Überlebt"], tod: false });
  assert.deepEqual(liesInschrift("Hier wohnte Dora Beispiel Jg. 1900 ‚Polenaktion‘ 1938 Bentschen/Zbaszyn für tot erklärt", "Dora Beispiel").zeilen, ["Jg. 1900", "‚Polenaktion‘ 1938 Bentschen/Zbaszyn", "Für tot erklärt"]);
  assert.deepEqual(liesInschrift("HIER WOHNTE EMIL BEISPIEL JG. 1900 „SCHUTZHAFT“ 1938 DACHAU TOT 1939", "Emil Beispiel").zeilen, ["Jg. 1900", "„Schutzhaft“ 1938 Dachau", "Tot 1939"]);
});

test("erkennt Tag, Jahr und Ziel einer Deportation", () => {
  assert.deepEqual(deportation(["Jg. 1880", "Deportiert 1.3.1943", "Ermordet in Auschwitz"]), { tag: "1943-03-01", jahr: "1943", ziel: "Auschwitz" });
  assert.deepEqual(deportation(["Deportiert 1942 Theresienstadt 1944 Auschwitz"]), { tag: null, jahr: "1942", ziel: "Theresienstadt" });
  assert.equal(deportation(["Flucht 1938 England"]), null);
  const d = deportationen([{ z: ["Deportiert 1941 Minsk"] }, { z: ["Deportiert 1941 Minsk"] }, { z: ["Deportiert 1942 Riga"] }]);
  assert.deepEqual(d.groesste[0], { tag: "1941", anzahl: 2, ziel: "Minsk" });
});

test("liest die Listen der Städte", () => {
  const b = liesBerlin(`<td class="views-field-last-name"><a href="/de/teststr/1/anna">Anna  Beispiel (geb. Muster ) </a></td><td class="birthday__year">1880 </td><td class="field-district">Mitte </td><td class="views-field-street">Teststr. 1 </td><a href="?page=374">`);
  assert.equal(b.letzte, 374);
  assert.deepEqual([b.personen[0].anzeige, b.personen[0].name, b.personen[0].geboren, b.personen[0].stadtteil], ["Anna Beispiel (geb. Muster)", "Beispiel, Anna", "1880", "Mitte"]);
  const h = liesHamburg(`<li><p class="name"> <a href="https://stolpersteine-hamburg.de/item/bodo--1" class="x">Bodo Beispiel</a></p><p class="address">Altona<br> Testweg 2</p><p class="year">geb. 1890</p></li><a href="/p:191">`);
  assert.deepEqual([h.letzte, h.personen[0].adresse, h.personen[0].stadtteil, h.personen[0].geboren], [191, "Testweg 2", "Altona", "1890"]);
  const zelle = t => `<td class='row_0'><a href='detail.php?id=7'>${t}</a></td>`;
  const br = liesBremen(`<table><tr>${zelle("ter Beispiel")}${zelle("Anna")}${zelle("Gr. Teststr.4/6")}<td class='row_0r'><a href='detail.php?id=7'>*1880</a></td></tr></table><a href="?site=29&amp;such_name=">`);
  assert.deepEqual([br.letzte, br.personen[0].name, br.personen[0].adresse, br.personen[0].geboren, br.personen[0].link], [29, "ter Beispiel, Anna", "Große Teststr. 4/6", "1880", "https://stolpersteine-bremen.de/detail.php?id=7"]);
  const [k] = liesKoeln(`{| class="wikitable"
! Bild
! Name sowie Details zur Inschrift
! Adresse
! Info
|-
| [[Datei:x.jpg|120px]]
| Hier wohnte<br />'''Carl Platzhalter''' (<small>Jahrgang</small> 1905)
: Deportiert 1941
: Łódź
: Ermordet 1942 in
: Kulmhof
| Testgasse 3<br /><small>({{Coordinate|simple=y|NS=50.9|EW=6.9|region=DE-NW}})</small>
| Text
|}`, "Test");
  assert.deepEqual([k.adresse, k.punkt, k.text, k.tod], ["Testgasse 3", [50.9, 6.9], ["Jg. 1905", "Deportiert 1941 Łódź", "Ermordet 1942 in Kulmhof"], true]);
});

test("bestätigt mit Jahrgang nur bei gleichem Nachnamen und gleichem Haus", () => {
  const wer = (name, adresse, jahr) => ({ name, adresse, stadtteil: "", zeilen: [`geb. ${jahr}`], text: [`Jg. ${jahr}`], punkt: null, tod: false });
  const zweite = (name, adresse, geboren) => ({ name, anzeige: name, adresse, geboren, stadtteil: "Test", tod: "", schicksal: "", verlegt: "", link: "https://stolpersteine-hamburg.de/item/x--1" });
  const { treffer } = gleicheAb([wer("Cilly Beispiel", "Weg 1", 1880), wer("Dora Muster", "Weg 9", 1890), wer("Emil Test", "Weg 5", 1870)],
    [zweite("Beispiel, Cäcilie", "Weg 1", "1880"), zweite("Muster, Berta", "Weg 8", "1890"), zweite("Test, Emil", "Weg 5", "1871")], { nurJahrgang: true });
  assert.deepEqual(treffer.map(t => aufbereitet(t, "hamburg")), [
    { n: "Cilly Beispiel", a: "Weg 1", s: "Test", z: ["Jg. 1880"], b: "x--1", h: ["Name: Beispiel, Cäcilie"] },
    { n: "Emil Test", a: "Weg 5", s: "Test", z: ["Jg. 1870"], b: "x--1", h: ["Geburtsjahr: 1871"] }]);
});

test("trennt gleichnamige Straßen in verschiedenen Ortsteilen", () => {
  const p = (n, a, s, punkt) => ({ n, a, s, z: [], p: punkt });
  const v = baueVerzeichnis([p("A", "Dorfstraße 1", "Nord", [52.6, 13.3]), p("B", "Dorfstraße 1", "Süd", [52.4, 13.3]), p("C", "Dorfstraße 2", "Süd", [52.401, 13.3])], {}, true);
  assert.deepEqual(v.strassen.map(s => [s.name, s.anzahl]), [["Dorfstraße (Nord)", 1], ["Dorfstraße (Süd)", 2]]);
  assert.equal(new Set(v.haeuser.map(h => h.id)).size, 3);
});

const GRENZEN = { berlin: [52.33, 52.7, 13.05, 13.78], hamburg: [53.38, 53.98, 8.4, 10.35], koeln: [50.82, 51.09, 6.76, 7.17], bremen: [53.0, 53.24, 8.48, 9.0] };
for (const stadt of STAEDTE.slice(1)) test(`die Daten für ${stadt.name} sind in sich stimmig`, () => {
  const lies = d => JSON.parse(readFileSync(new URL(`../docs/${d}`, import.meta.url), "utf8"));
  const personen = lies(`daten/${stadt.datei}.json`), a = lies(`daten/${stadt.auswertung}.json`), [sued, nord, west, ost] = GRENZEN[stadt.id];
  assert.equal(personen.length, a.bestaetigt);
  assert.equal(a.bestaetigt + a.nurErste, a.erste);
  assert.equal(a.bestaetigt + a.nurZweite, a.zweite);
  assert.equal(personen.filter(p => !p.h).length, a.ohneAbweichung);
  assert.equal(personen.filter(p => p.t).length, a.tot);
  const jahr = new Date().getFullYear();
  for (const p of personen) {
    assert.ok(p.n && p.a && p.s, JSON.stringify(p));
    assert.ok(!/[{}[\]<>]|''/.test([p.n, p.a, ...p.z].join(" ")), `Reste: ${JSON.stringify(p)}`);
    if (p.p) assert.ok(p.p[0] > sued && p.p[0] < nord && p.p[1] > west && p.p[1] < ost, `außerhalb: ${p.n}`);
    const voll = /^geb\. \d+\.\s?\d+\.\s?(\d{4})/.exec(p.z.find(z => /^geb\. \d/.test(z)) ?? "");
    if (!p.t && voll) assert.ok(Number(voll[1]) < jahr - 110, `volles Geburtsdatum: ${p.n}`);
  }
  for (const k of lies(`karte/kacheln-${stadt.id}.json`)) assert.ok(existsSync(new URL(`../docs/karte/${k.replaceAll("/", "-")}.png`, import.meta.url)), k);
});
