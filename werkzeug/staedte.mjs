// Lädt Berlin, Hamburg, Köln und Bremen, gleicht je zwei Quellen ab und schreibt docs/daten/<stadt>.json.
// Läuft monatlich in GitHub Actions. Aufruf: node werkzeug/staedte.mjs [berlin|hamburg|koeln|bremen ...]
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { langeStrasse } from "../docs/suche.js";
import { STAEDTE } from "../docs/staedte.js";
import { gleicheAb } from "./abgleich.mjs";
import { hole, speichere } from "./holen.mjs";
import { deportation, liesInschrift } from "./inschrift.mjs";
import { liesBerlin, liesBremen, liesHamburg, liesKoeln, liesKoelnListe } from "./listen.mjs";

const pfad = p => fileURLToPath(new URL(p, import.meta.url));
const ordner = pfad("../docs/daten/"), cache = pfad("../.cache/");
const KOPF = { headers: { "user-agent": "themenseite/1.0 (AI-Scraper)" }, pause: 20_000, versuche: 6 };
const warte = ms => new Promise(weiter => setTimeout(weiter, ms));
const heute = new Date().toISOString().slice(0, 10);

// Zwischenspeicher für 20 Tage, damit ein zweiter Lauf die Seiten nicht noch einmal abruft.
async function gemerkt(datei, lade) {
  const ziel = cache + datei;
  try { if (Date.now() - statSync(ziel).mtimeMs < 20 * 864e5) return readFileSync(ziel, "utf8"); } catch { /* noch nicht da */ }
  const text = await lade();
  mkdirSync(ziel.replace(/[^/]+$/, ""), { recursive: true });
  writeFileSync(ziel, text);
  return text;
}
const text = async (url, kopf = KOPF) => (await hole(url, kopf)).text();

async function wikidata(stadt, gebiet, mitStadtteil = false) {
  const frage = bedingung => gemerkt(`${stadt}/wikidata-${bedingung.name}.json`, async () => {
    await warte(1500);
    return text("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(`SELECT ?s ?x WHERE { ?s wdt:P31 wd:Q26703203; wdt:P131 ?b. ?b wdt:P131* wd:${gebiet}. ${bedingung.muster} }`));
  });
  const felder = [["inschrift", "?s wdt:P1684 ?x."], ["adresse", "?s wdt:P6375 ?x."], ["punkt", "?s wdt:P625 ?x."], ["name", "?s rdfs:label ?x. FILTER(LANG(?x) = \"de\")"], ...(mitStadtteil ? [["stadtteil", "?b rdfs:label ?x. FILTER(LANG(?x) = \"de\")"]] : [])];
  const steine = new Map();
  for (const [name, muster] of felder)
    for (const { s, x } of JSON.parse(await frage({ name, muster })).results.bindings) {
      if (!steine.has(s.value)) steine.set(s.value, { inschrift: new Set(), adresse: new Set(), punkt: new Set(), name: new Set(), stadtteil: new Set() });
      steine.get(s.value)[name].add(x.value);
    }
  return [...steine].sort(([a], [b]) => a.localeCompare(b)).flatMap(([id, e]) => {
    const [titel = ""] = e.name, [inschrift = ""] = e.inschrift;
    if (!/stolperstein (?:für )?/i.test(titel) || !inschrift) return [];
    const name = titel.replace(/^.*?stolperstein (?:für )?/i, "").replace(/ \(\d{4}\)$/, "").trim();
    const adresse = [...e.adresse].sort((a, b) => b.length - a.length || a.localeCompare(b))[0] ?? "";
    const m = /Point\(([\d.]+) ([\d.]+)\)/.exec([...e.punkt].sort()[0] ?? "");
    const { geb, zeilen, tod } = liesInschrift(inschrift, name);
    return [{ id: id.split("/").at(-1), name, adresse: adresse.split("-->")[0].split(",")[0].replace(/ Hstelle /, "/Haltestelle ").trim(), stadtteil: [...e.stadtteil].sort()[0] ?? "", zeilen: geb ? [`geb. ${geb}`] : [], punkt: m && [Number(m[2]), Number(m[1])], text: zeilen, tod, verlegt: null }];
  });
}

async function seiten(stadt, url, von, bis, lies) {
  const alle = [];
  for (let i = von; i <= bis; i++) {
    const seite = lies(await gemerkt(`${stadt}/seite-${i}.html`, async () => { await warte(500); return text(url.replace("#", i)); }));
    if (i === von) bis = seite.letzte;
    if (!seite.personen.length) throw new Error(`${stadt}: Seite ${i} ist leer. Hat sich der Aufbau geändert?`);
    alle.push(...seite.personen);
  }
  return [...new Map(alle.map(p => [p.link, p])).values()];
}

async function koeln() {
  const API = "https://de.wikipedia.org/w/api.php?format=json&formatversion=2&";
  const liste = await gemerkt("koeln/wikipedia.json", async () => {
    const { query } = JSON.parse(await text(`${API}action=query&list=allpages&apprefix=${encodeURIComponent("Liste der Stolpersteine im Kölner")}&apfilterredir=nonredirects&aplimit=200`));
    const titel = query.allpages.map(p => p.title), gefunden = [];
    for (let i = 0; i < titel.length; i += 50) {
      let weiter = {};
      do {
        await warte(8000);
        const antwort = JSON.parse(await text(API + new URLSearchParams({ action: "query", prop: "revisions", rvprop: "content|ids|timestamp", rvslots: "main", titles: titel.slice(i, i + 50).join("|"), ...weiter })));
        gefunden.push(...antwort.query.pages.filter(p => p.revisions).map(p => ({ titel: p.title, stand: p.revisions[0].timestamp.slice(0, 10), text: p.revisions[0].slots.main.content })));
        weiter = antwort.continue;
      } while (weiter);
    }
    if (gefunden.length !== titel.length || titel.length < 40) throw new Error(`Köln: ${gefunden.length} von ${titel.length} Listen geladen`);
    return JSON.stringify(gefunden);
  });
  const offen = await gemerkt("koeln/stadt.json", () => text("https://geoportal.stadt-koeln.de/arcgis/rest/services/politik_und_verwaltung/stolpersteine/MapServer/2/query?where=id+is+not+null&outFields=*&returnGeometry=true&outSR=4326&f=pjson"));
  const stadtteile = JSON.parse(liste);
  return { erste: stadtteile.flatMap(s => liesKoeln(s.text, s.titel.replace("Liste der Stolpersteine im Kölner Stadtteil ", ""))), zweite: liesKoelnListe(JSON.parse(offen)), stand: stadtteile.map(s => s.stand).sort().at(-1) };
}

const LADEN = {
  berlin: async () => ({ stand: heute, erste: await wikidata("berlin", "Q64"), zweite: await seiten("berlin", "https://www.stolpersteine-berlin.de/de/stolpersteine-finden?page=#", 0, 1, liesBerlin) }),
  hamburg: async () => ({ stand: heute, erste: await wikidata("hamburg", "Q1055"), zweite: await seiten("hamburg", "https://stolpersteine-hamburg.de/suchergebnisse/p:#", 1, 2, liesHamburg) }),
  koeln,
  bremen: async () => ({ stand: heute, erste: await wikidata("bremen", "Q24879", true), zweite: await seiten("bremen", "https://stolpersteine-bremen.de/suche.php?site=#", 1, 2, liesBremen) }),
};
const QUELLEN = { berlin: ["wikidata-berlin", "berlin"], hamburg: ["wikidata-hamburg", "hamburg"], koeln: ["wikipedia-koeln", "koeln"], bremen: ["wikidata-bremen", "bremen"] };

export function aufbereitet(t, stadt) {
  const basis = STAEDTE.find(s => s.id === stadt)?.linkBasis;
  const { wiki: w, liste: l } = t, h = [];
  if (t.abweichung.includes("name")) h.push(`Name: ${l.anzeige ?? l.name}`);
  if (t.abweichung.includes("geburt")) h.push(`Geburtsjahr: ${l.geboren}`);
  if (t.abweichung.includes("adresse")) h.push(`Adresse: ${l.adresse}`);
  return {
    n: w.name, a: langeStrasse(w.adresse), s: w.stadtteil || l.stadtteil, z: w.text,
    ...(w.punkt && { p: w.punkt.map(x => Math.round(x * 1e5) / 1e5) }),
    ...(basis && l.link?.startsWith(basis) && { b: l.link.slice(basis.length) }), ...(w.tod && { t: 1 }), ...(h.length && { h }),
  };
}

// Mit genauem Tag, wo die Steine ihn nennen (Berlin, Köln), sonst nach Jahr und Ziel (Hamburg).
export function deportationen(personen) {
  const alle = personen.map(p => deportation(p.z)).filter(Boolean);
  const mitTag = alle.filter(d => d.tag).length > alle.length / 2;
  const gruppen = Map.groupBy(alle.filter(d => mitTag ? d.tag : d.ziel), d => mitTag ? d.tag : `${d.jahr} ${d.ziel}`);
  return {
    genannt: alle.length, mitTag,
    groesste: [...gruppen.values()].sort((a, b) => b.length - a.length).slice(0, 6).map(g => {
      const ziele = Map.groupBy(g.filter(d => d.ziel), d => d.ziel), [haupt] = [...ziele].sort((a, b) => b[1].length - a[1].length);
      return { tag: mitTag ? g[0].tag : g[0].jahr, anzahl: g.length, ziel: haupt && haupt[1].length > g.length / 2 ? haupt[0] : null };
    }),
  };
}

async function verarbeite(stadt) {
  const { erste, zweite, stand } = await LADEN[stadt]();
  const ab = gleicheAb(erste, zweite, { nurJahrgang: true });
  const eintraege = ab.treffer.map(t => aufbereitet(t, stadt));
  if (eintraege.length < 0.8 * Math.min(erste.length, zweite.length)) throw new Error(`${stadt}: nur ${eintraege.length} von ${erste.length} und ${zweite.length} bestätigt`);
  const datei = `${stadt}.json`, [q1, q2] = QUELLEN[stadt];
  await speichere(ordner, { quelle: q1, datei, stand, eintraege });
  const quellen = JSON.parse(readFileSync(`${ordner}quellen.json`, "utf8"));
  Object.assign(quellen.find(q => q.id === q2), { stand: heute, abgerufen: heute });
  writeFileSync(`${ordner}quellen.json`, JSON.stringify(quellen, null, 1) + "\n");
  const offen = {};
  for (const w of ab.nurWiki) if (w.adresse) offen[langeStrasse(w.adresse)] = (offen[langeStrasse(w.adresse)] ?? 0) + 1;
  const dep = deportationen(eintraege);
  const a = {
    erste: erste.length, zweite: zweite.length, bestaetigt: eintraege.length, ohneAbweichung: eintraege.filter(p => !p.h).length,
    tot: eintraege.filter(p => p.t).length, nurErste: ab.nurWiki.length, nurZweite: ab.nurListe.length,
    jahrgangGeprueft: ab.treffer.filter(t => !t.geburtOffen).length, deportationen: dep, offeneAdressen: offen,
  };
  writeFileSync(`${ordner}${stadt}-auswertung.json`, JSON.stringify(a, null, 1) + "\n");
  writeFileSync(`${cache}${stadt}/abgleich.json`, JSON.stringify(ab, null, 1));
  const { offeneAdressen: _, ...kurz } = a;
  console.log(stadt, JSON.stringify(kurz));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(cache, { recursive: true });
  for (const stadt of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(LADEN)) await verarbeite(stadt);
}
