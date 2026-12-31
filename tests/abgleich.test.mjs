import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { meter } from "../docs/geo.js";
import { baueVerzeichnis, inDerNaehe, lesbar, vorschlaege } from "../docs/suche.js";
import { gleicheAb } from "../werkzeug/abgleich.mjs";
import { auswertung, person } from "../werkzeug/aufbereiten.mjs";
import { daten, geburt, liesListe } from "../werkzeug/wiki.mjs";

// Alle Personen und Adressen in diesen Tests sind Platzhalter, keine echten Schicksale.
const WIKI = `{| class="wikitable"
! Adresse
! Name
! Verfolgungsschicksal
! Verlegedatum
! Bild
|- style="vertical-align:top"
|rowspan= 2|{{Anker|x}}Teststr. 1<br />{{Coordinate|simple=y|NS=50.1|EW=8.6|region=DE-HE}}<br />[[Datei:Bild, 1.jpg|100px]]
|data-sort-value="Beispiel, Anna"|'''[https://frankfurt.de/frankfurt-entdecken-und-erleben/stadtportrait/stadtgeschichte/stolpersteine/x/beispiel Anna Beispiel]'''
|Hier wohnte <br />Anna Beispiel<br />geb. Muster<br />geb. 2. März 1880<br />deportiert 1.1.1942<br />[[Ghetto Minsk|Minsk]]<br />ermordet 3.2.1942
|data-sort-value="2020"|5. Okt. 2020
|
|-
|'''Bodo Beispiel'''
|Bodo Beispiel<br />geb. 4.5.1925<br />Flucht 6.7.1938<br />England
|{{DatumZelle|2020-10-05}}
|
|-
| Musterweg 9
|'''Carl Platzhalter'''
|Carl Platzhalter<br />geb. 1.1.1890
| nicht verlegt
|
|}`;
const zeile = (adresse, name, geboren, tod, schicksal = "") => ({ adresse, stadtteil: "Test", name, geboren, tod, schicksal, verlegt: "5.10.2020" });
const LISTE = [
  zeile("Teststraße 1", "Beispiel, Anna", "2.3.1880", "4.2.1942", "1.1.1942 Ghetto Minsk"),
  zeile("Teststraße 3", "Beispiel, Bodo", "4.5.1926", ""),
  zeile("Teststraße 7", "Nurhier, Dora", "1.1.1900", "unbekannt"),
];
const ergebnis = () => { const wiki = liesListe(WIKI, "Test"); return gleicheAb(wiki, LISTE); };

test("liest Tabellen mit verbundenen Zellen", () => {
  const e = liesListe(WIKI, "Test");
  assert.deepEqual(e.map(x => [x.adresse, x.name, x.verlegt]), [["Teststr. 1", "Anna Beispiel", "2020-10-05"], ["Teststr. 1", "Bodo Beispiel", "2020-10-05"], ["Musterweg 9", "Carl Platzhalter", null]]);
  assert.deepEqual(e[1].punkt, [50.1, 8.6]);
  assert.ok(e[0].zeilen.includes("Minsk"));
});

test("liest Daten und Geburtsangaben", () => {
  assert.deepEqual(daten("am 5. März 1942, 03.07.1941 und 19.10.41"), ["1942-03-05", "1941-07-03"]);
  assert.deepEqual(daten("21.20.1880"), []);
  assert.equal(geburt(["A B, geb. Muster", "geb. 1.2.1903"]), "1903-02-01");
  assert.equal(geburt(["A B", "Jg. 1903"]), "1903");
  assert.equal(geburt(["A B", "3.8.1920", "Flucht 1938"]), "1920-08-03");
  assert.equal(geburt(["A B", "19.4 1928"]), "1928-04-19");
  assert.equal(geburt(["A B", "geb.18.11,1912"]), "1912-11-18");
  assert.equal(geburt(["A B", "geb. 1.8.1937Flucht: August 1938"]), "1937-08-01");
  assert.equal(geburt(["A B", "Flucht 1938", "deportiert 1.1.1942"]), null);
});

test("bestätigt nur, wer in beiden Quellen steht, und nennt Abweichungen", () => {
  const { treffer, nurWiki, nurListe } = ergebnis();
  assert.deepEqual(treffer.map(t => [t.wiki.name, t.abweichung, t.tot]), [["Anna Beispiel", ["tod"], true], ["Bodo Beispiel", ["geburt", "adresse"], false]]);
  assert.deepEqual(nurWiki.map(w => w.name), ["Carl Platzhalter"]);
  assert.deepEqual(nurListe.map(l => l.name), ["Nurhier, Dora"]);
  assert.deepEqual(treffer[0].deportiert, ["1942-01-01"]);
  const a = auswertung(ergebnis(), 3, 3);
  assert.equal(a.bestaetigt, 2);
  assert.deepEqual(a.deportationstage, [{ tag: "1942-01-01", anzahl: 1, ziel: "Minsk" }]);
  assert.deepEqual(a.offeneAdressen, { "Musterweg 9": 1 });
});

test("zeigt von Menschen, die noch leben könnten, nur das Geburtsjahr", () => {
  const [anna, bodo] = ergebnis().treffer.map(t => person(t, 2026));
  assert.deepEqual(anna.z, ["geb. Muster", "geb. 2. März 1880", "deportiert 1.1.1942", "Minsk", "ermordet 3.2.1942"]);
  assert.deepEqual(anna.h, ["Todestag: 4.2.1942"]);
  assert.deepEqual(bodo.z, ["geb. 1925", "Flucht 6.7.1938", "England"]);
  assert.deepEqual(bodo.h, ["Geburt: 1926", "Adresse: Teststraße 3"]);
});

test("findet Straßen, Stadtteile und Namen", () => {
  const p = (n, a, s, punkt) => ({ n, a, s, z: [], ...(punkt && { p: punkt }) });
  const v = baueVerzeichnis([p("Anna Müller", "Große Teststraße 10", "Nord", [50.1, 8.6]), p("Bodo Stern", "Große Teststraße 9", "Nord"), p("Carl Test", "Grosse Teststr. 9", "Süd"), p("Dora Weg", "Weg 1", "Süd", [50.2, 8.6])], { "Weg 3": 2 });
  assert.deepEqual(v.strassen.map(s => [s.name, s.anzahl, s.offen]), [["Große Teststraße", 3, 0], ["Weg", 1, 2]]);
  assert.deepEqual(v.strassen[0].haeuser.map(h => h.personen.length), [2, 1]);
  const erste = t => { const [x] = vorschlaege([v], t); return x && (x.e.name ?? x.e.n); };
  assert.equal(erste("grosse teststr. 9"), "Große Teststraße");
  assert.equal(erste("mueller"), "Anna Müller");
  assert.equal(erste("süd"), "Süd");
  assert.equal(erste("xyz"), undefined);
  assert.deepEqual(inDerNaehe(v.haeuser, [50.1, 8.601]).map(h => h.adresse), ["Große Teststraße 10"]);
  assert.ok(Math.abs(meter([50, 8], [51, 8]) - 111195) < 10);
  assert.equal(lesbar(["geb. 1.2.1903", "Jg. 1903", "tod 1.1.1942,"]), "geboren 1.2.1903 · Jahrgang 1903 · Tod 1.1.1942");
});

test("die veröffentlichten Daten sind in sich stimmig", () => {
  const lies = d => JSON.parse(readFileSync(new URL(`../docs/daten/${d}`, import.meta.url), "utf8"));
  const personen = lies("personen.json"), a = lies("auswertung.json"), { werte } = lies("werte.json");
  assert.equal(personen.length, a.bestaetigt);
  assert.equal(a.bestaetigt + a.nurWikipedia, a.wikipedia);
  assert.equal(a.bestaetigt + a.nurListe, a.liste);
  assert.equal(personen.filter(p => p.t).length, a.tot);
  assert.equal(personen.filter(p => !p.h).length, a.ohneAbweichung);
  assert.equal(werte.zuerkannt.wert + werte.abgelehnt.wert + werte.sonstige.wert, werte.antraege.wert);
  const jahr = new Date().getFullYear();
  for (const p of personen) {
    assert.ok(p.n && p.a && p.s, JSON.stringify(p));
    assert.ok(!/[{}[\]<>]|''/.test([p.n, p.a, ...p.z].join(" ")), `Reste von Wikitext: ${JSON.stringify(p)}`);
    if (p.p) assert.ok(p.p[0] > 50.01 && p.p[0] < 50.23 && p.p[1] > 8.47 && p.p[1] < 8.81, `außerhalb Frankfurts: ${p.n}`);
    const g = geburt(p.z);
    if (!p.t) assert.ok(!p.z.some(z => /\bgeb/.test(z) && /\d\.\d{2}$/.test(z)), `kurzes Geburtsdatum: ${p.n}`);
    if (!p.t && g?.length === 10 && !p.h?.some(h => /^Tod/.test(h))) assert.ok(Number(g.slice(0, 4)) < jahr - 110, `volles Geburtsdatum: ${p.n}`);
  }
});
