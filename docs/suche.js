// Suche und Gruppierung ohne Bezug zur Oberfläche. Wird auch vom Abgleich in werkzeug/ genutzt.
import { meter } from "./geo.js";

export const falte = t => (t ?? "").toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
  .replace(/ł/g, "l").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ph/g, "f").replace(/[^a-z0-9 ]+/g, " ");
const eng = t => falte(t).replace(/\s/g, "");

// „Arndtstr. 33“ und „Arndtstraße 33“ sind dieselbe Adresse.
export const langeStrasse = a => a.replace(/(s|S)tr\.?(?=\s|$)/g, "$1traße").replace(/\s+/g, " ").trim();
export function anschrift(adresse) {
  const m = /^([^\d(]*)(\d+)?/.exec(langeStrasse(adresse.split("/")[0]));
  return { name: m[1].trim(), strasse: eng(m[1]), nummer: m[2] ?? "" };
}

const haeufigste = werte => {
  const zahl = new Map();
  for (const w of werte) zahl.set(w, (zahl.get(w) ?? 0) + 1);
  return [...zahl].sort((a, b) => b[1] - a[1])[0][0];
};
const gruppiere = (liste, schluessel) => {
  const gruppen = new Map();
  for (const e of liste) {
    const k = schluessel(e);
    if (!gruppen.has(k)) gruppen.set(k, []);
    gruppen.get(k).push(e);
  }
  return gruppen;
};

// Teilt Bewohner gleichnamiger Straßen nach Lage: Was weiter als 1,5 Kilometer auseinanderliegt, gehört nicht zusammen.
function trenne(leute) {
  const gruppen = [];
  for (const p of leute.filter(p => p.p)) {
    const nah = gruppen.filter(g => g.some(q => meter(p.p, q.p) < 1500));
    const neu = [p, ...nah.flat()];
    for (const g of nah) gruppen.splice(gruppen.indexOf(g), 1);
    gruppen.push(neu);
  }
  if (gruppen.length < 2) return [leute];
  for (const p of leute.filter(p => !p.p)) (gruppen.find(g => g.some(q => q.s === p.s)) ?? gruppen[0]).push(p);
  const platz = new Map(leute.map((p, i) => [p, i]));
  return gruppen.map(g => g.sort((a, b) => platz.get(a) - platz.get(b))).sort((a, b) => platz.get(a[0]) - platz.get(b[0]));
}

const namensteile = new WeakMap();
const teileVon = p => { if (!namensteile.has(p)) namensteile.set(p, falte(p.n).split(/\s+/)); return namensteile.get(p); };

export function baueVerzeichnis(personen, offen = {}, gleichnamige = false) {
  const offeneJeStrasse = new Map();
  for (const [adresse, anzahl] of Object.entries(offen)) {
    const k = anschrift(adresse).strasse;
    offeneJeStrasse.set(k, (offeneJeStrasse.get(k) ?? 0) + anzahl);
  }
  const strassen = [...gruppiere(personen, p => anschrift(p.a).strasse)].flatMap(([id, leute]) => {
    // In Berlin gibt es viele Straßennamen mehrfach. Was weit auseinanderliegt, ist nicht dieselbe Straße.
    const orte = gleichnamige ? trenne(leute) : [leute], name = haeufigste(leute.map(p => anschrift(p.a).name));
    return orte.map(gruppe => {
      const teil = haeufigste(gruppe.map(p => p.s));
      return orte.length === 1 ? { id, name, leute } : { id: `${id}-${eng(teil)}${orte.filter(g => g !== gruppe && haeufigste(g.map(p => p.s)) === teil).length ? orte.indexOf(gruppe) : ""}`, name: `${name} (${teil})`, grund: id, leute: gruppe };
    });
  }).map(({ id, name, grund = id, leute }) => ({
    id, name,
    stadtteile: [...new Set(leute.map(p => p.s))].sort((a, b) => a.localeCompare(b, "de")),
    anzahl: leute.length,
    offen: offeneJeStrasse.get(grund) ?? 0,
    haeuser: [...gruppiere(leute, p => eng(langeStrasse(p.a)))].map(([haus, bewohner]) => ({
      id: `${id}/${haus}`, adresse: bewohner[0].a, strasse: id, punkt: bewohner.find(p => p.p)?.p ?? null, personen: bewohner,
    })).sort((a, b) => a.adresse.localeCompare(b.adresse, "de", { numeric: true })),
  })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const stadtteile = [...new Set(personen.map(p => p.s))].sort((a, b) => a.localeCompare(b, "de"))
    .map(name => ({ id: eng(name), name, strassen: strassen.filter(s => s.stadtteile.includes(name)), anzahl: personen.filter(p => p.s === name).length }));
  return { strassen, stadtteile, personen, haeuser: strassen.flatMap(s => s.haeuser) };
}

// Vorschläge zur Eingabe: erst Straßen, dann Stadtteile, dann Namen.
export function vorschlaege({ strassen, stadtteile, personen }, eingabe, hoechstens = 8) {
  const roh = langeStrasse(eingabe.replace(/\d.*$/, "")), suche = eng(roh);
  if (suche.length < 2) return [];
  const rang = text => { const t = eng(text); return t.startsWith(suche) ? 0 : falte(text).split(/\s+/).some(w => w.startsWith(suche)) ? 1 : t.includes(suche) ? 2 : 9; };
  const finde = (liste, art, text) => liste.map(e => ({ art, e, r: rang(text(e)) })).filter(x => x.r < 9)
    .sort((a, b) => a.r - b.r || b.e.anzahl - a.e.anzahl || text(a.e).localeCompare(text(b.e), "de"));
  const orte = [...finde(stadtteile, "stadtteil", s => s.name), ...finde(strassen, "strasse", s => s.name)].sort((a, b) => a.r - b.r);
  const worte = falte(roh).split(/\s+/).filter(Boolean);
  const namen = personen.filter(p => {
    const teile = teileVon(p);
    return worte.every(w => teile.some(t => t.startsWith(w)));
  }).map(e => ({ art: "person", e, r: 1 }));
  const platz = namen.length ? Math.max(hoechstens - Math.min(namen.length, 3), hoechstens - 3) : hoechstens;
  const ersteOrte = orte.slice(0, platz);
  return [...ersteOrte, ...namen.slice(0, hoechstens - ersteOrte.length)].map(({ art, e }) => ({ art, e }));
}

export const inDerNaehe = (haeuser, ort, umkreis = 1500, hoechstens = 12) => haeuser
  .filter(h => h.punkt).map(h => ({ ...h, entfernung: meter(ort, h.punkt) }))
  .filter(h => h.entfernung <= umkreis).sort((a, b) => a.entfernung - b.entfernung).slice(0, hoechstens);

// Wikipedia-Kurzformen lesbarer machen.
export const lesbar = zeilen => zeilen.map(z => z.replace(/^geb\.?\s*(?=\d)/i, "geboren ").replace(/^jg\.?\s*(?=\d)/i, "Jahrgang ")
  .replace(/^tot (?=\d)/, "gestorben ").replace(/^tod\b/, "Tod").replace(/[,;]$/, "")).join(" · ");
