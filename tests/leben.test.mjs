import assert from "node:assert/strict";
import test from "node:test";
import { alterBeiDeportation, alterText, anDiesemTag, geboren, geburtsname, haushalte, kurz } from "../docs/leben.js";
import { baueVerzeichnis, vorschlaege } from "../docs/suche.js";

// Alle Personen in diesen Tests sind Platzhalter, keine echten Schicksale.
const p = (n, z, h) => ({ n, a: "Testweg 1", s: "Test", z, ...(h && { h }) });

test("liest Geburt und Geburtsnamen in allen Schreibweisen", () => {
  assert.deepEqual(["geb. 2.3.1880", "2. 3. 1880", "geb. 2. März 1880", "Jg. 1880"].map(z => geboren(p("A B", [z])).j), [1880, 1880, 1880, 1880]);
  assert.equal(geboren(p("A B", ["Flucht 1938"])), null);
  assert.equal(geburtsname(p("A B", ["geb. Muster", "geb. 2.3.1880"])), "Muster");
  assert.equal(geburtsname(p("A B", ["geb. 2.3.1880"])), null);
});

test("rechnet das Alter nur aus eindeutigen Angaben", () => {
  assert.deepEqual(alterBeiDeportation(p("A B", ["geb. 2.3.1930", "deportiert 1.3.1942"])), { jahre: 11, genau: true });
  assert.deepEqual(alterBeiDeportation(p("A B", ["geb. 2. März 1930", "Deportation: 2.3.1942 Riga"])), { jahre: 12, genau: true });
  assert.equal(alterText(p("A B", ["Jg. 1930", "Deportiert 1942 Riga"])), "mit etwa 12 Jahren deportiert");
  assert.equal(alterText(p("A B", ["Jg. 1942", "Deportiert 9.12.1942"])), "im ersten Lebensjahr deportiert");
  // Das Jahr gehört zur zweiten Deportation, oder die Quellen widersprechen sich.
  assert.equal(alterText(p("A B", ["Jg. 1930", "Deportiert Theresienstadt 1944 Auschwitz"])), null);
  assert.equal(alterText(p("A B", ["Jg. 1930", "Deportiert", "Deportiert 1944 Auschwitz"])), null);
  assert.equal(alterText(p("A B", ["Jg. 1930", "Deportiert 1942"], ["Geburtsjahr: 1931"])), null);
});

test("fasst ein Schicksal in einer Zeile zusammen", () => {
  assert.equal(kurz(p("A B", ["geb. Muster", "Jg. 1930", "Deportiert 1942 Riga", "ermordet 1943"])), "Jahrgang 1930 · mit etwa 12 Jahren deportiert · Ermordet 1943");
  assert.equal(kurz(p("A B", ["Jg. 1930", "Flucht 1938 England"])), "Jahrgang 1930 · Flucht 1938 England");
  assert.equal(kurz(p("A B", [])), "");
});

test("findet, was an einem Kalendertag geschah, aber keine Geburtstage", () => {
  const leute = [p("A B", ["geb. 1.3.1935", "deportiert 1.3.1943"]), p("C D", ["Ermordet 1. März 1943"]), p("E F", ["Verhaftet 1.3.1940"]), p("G H", ["geb. 1.3.1938"]), p("I J", ["ermordet 1.3.1943"], ["Todestag: 2.3.1943"])];
  const fund = anDiesemTag(leute, 1, 3);
  assert.deepEqual([fund.jahr, fund.eintraege.map(e => e.p.n)], [1943, ["A B", "C D"]]);
  assert.equal(anDiesemTag(leute, 2, 3), null);
});

test("stellt gleiche Nachnamen im Haus zusammen, die Ältesten zuerst", () => {
  const g = haushalte([p("Kind Test", ["Jg. 1930"]), p("Anna Muster", ["Jg. 1890"]), p("Mutter Test", ["Jg. 1900"])]);
  assert.deepEqual(g.map(x => [x.name, x.personen.map(q => q.n)]), [["Test", ["Mutter Test", "Kind Test"]], ["Muster", ["Anna Muster"]]]);
});

test("sucht über mehrere Städte und nach Geburtsnamen", () => {
  const stadt = (name, leute) => Object.assign(baueVerzeichnis(leute), { stadt: { name } });
  const a = stadt("A", [{ ...p("Anna Weg", ["geb. Muster"]), a: "Bergweg 1" }]), b = stadt("B", [{ ...p("Bodo Stern", []), a: "Berg 2" }]);
  const wer = t => vorschlaege([a, b], t).map(x => `${x.e.name ?? x.e.n}/${x.stadt.name}`);
  assert.deepEqual(wer("berg"), ["Berg/B", "Bergweg/A"]);
  assert.deepEqual(wer("muster"), ["Anna Weg/A"]);
  assert.deepEqual(wer("test"), ["Test/A", "Test/B"].concat(wer("test").slice(2)));
});
