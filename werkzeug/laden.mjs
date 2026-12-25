// Lädt beide Quellen, gleicht sie ab und schreibt docs/daten/. Läuft täglich in GitHub Actions.
// Braucht Python mit pdfplumber für die PDF-Liste der Initiative.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gleicheAb } from "./abgleich.mjs";
import { auswertung, person } from "./aufbereiten.mjs";
import { hole, speichere } from "./holen.mjs";
import { liesListe } from "./wiki.mjs";

const pfad = p => fileURLToPath(new URL(p, import.meta.url));
const ordner = pfad("../docs/daten/"), cache = pfad("../.cache/");
const API = "https://de.wikipedia.org/w/api.php?format=json&formatversion=2&";
const KOPF = { headers: { "user-agent": "Mozilla/5.0 (compatible; themenseite/1.0)" }, pause: 20_000, versuche: 6 };
mkdirSync(cache, { recursive: true });

async function wikipedia() {
  const haupt = await (await hole(`${API}action=parse&prop=wikitext&page=Liste_der_Stolpersteine_in_Frankfurt_am_Main`, KOPF)).json();
  const titel = [...new Set([...haupt.parse.wikitext.matchAll(/'''\[\[(Liste der Stolpersteine in Frankfurt-[^|\]]+)/g)].map(m => m[1]))];
  if (titel.length < 30) throw new Error(`Wikipedia: nur ${titel.length} Stadtteillisten gefunden`);
  const seiten = new Map();
  let weiter = {};
  do {
    const frage = new URLSearchParams({ action: "query", prop: "revisions", rvprop: "content|ids|timestamp", rvslots: "main", redirects: "1", titles: titel.join("|"), ...weiter });
    const antwort = await (await hole(API + frage, KOPF)).json();
    for (const s of antwort.query.pages) if (s.revisions) seiten.set(s.title, s.revisions[0]);
    weiter = antwort.continue;
  } while (weiter);
  if (seiten.size !== titel.length) throw new Error(`Wikipedia: ${seiten.size} von ${titel.length} Stadtteillisten geladen`);
  return [...seiten].sort(([a], [b]) => a.localeCompare(b, "de")).map(([name, r]) => ({ name, stadtteil: name.replace("Liste der Stolpersteine in Frankfurt-", ""), version: r.revid, stand: r.timestamp.slice(0, 10), text: r.slots.main.content }));
}

async function initiative() {
  const seite = await (await hole("https://www.stolpersteine-frankfurt.de/de/dokumentation")).text();
  const link = /https:\/\/www\.stolpersteine-frankfurt\.de\/media\/[^"]*gesamtliste_nach_adressen_sortiert[^"]*?(\d{4}-\d\d-\d\d)\.pdf/.exec(seite);
  if (!link) throw new Error("Initiative: Gesamtliste nicht gefunden");
  const pdf = `${cache}liste.pdf`, json = `${cache}liste.json`;
  writeFileSync(pdf, Buffer.from(await (await hole(link[0])).arrayBuffer()));
  execFileSync("python3", ["-I", pfad("liste.py"), pdf, json], { stdio: "inherit" });
  return { stand: link[1], personen: JSON.parse(readFileSync(json, "utf8")) };
}

const seiten = await wikipedia(), liste = await initiative();
const wiki = seiten.flatMap(s => liesListe(s.text, s.stadtteil));
const abgleich = gleicheAb(wiki, liste.personen);
const zahlen = auswertung(abgleich, wiki.length, liste.personen.length);
if (zahlen.bestaetigt < 0.9 * liste.personen.length) throw new Error(`Nur ${zahlen.bestaetigt} von ${liste.personen.length} Personen bestätigt. Hat sich eine Quelle geändert?`);

const jahr = new Date().getFullYear();
const neu = await speichere(ordner, {
  quelle: "wikipedia", datei: "personen.json",
  stand: seiten.map(s => s.stand).sort().at(-1),
  eintraege: abgleich.treffer.map(t => person(t, jahr)),
});
const schreibe = (datei, inhalt) => writeFileSync(ordner + datei, JSON.stringify(inhalt, null, 1) + "\n");
schreibe("auswertung.json", { ...zahlen, seiten: seiten.map(({ name, version, stand }) => ({ name, version, stand })) });
const quellen = JSON.parse(readFileSync(`${ordner}quellen.json`, "utf8")), q = quellen.find(q => q.id === "initiative");
if (q.stand !== liste.stand) {
  Object.assign(q, { stand: liste.stand, abgerufen: new Date().toISOString().slice(0, 10) });
  schreibe("quellen.json", quellen);
}
// Der vollständige Abgleich bleibt lokal, zum Nachprüfen.
writeFileSync(`${cache}abgleich.json`, JSON.stringify(abgleich, null, 1));
const { seiten: _, offeneAdressen: __, ...kurz } = { ...zahlen, seiten };
console.log(neu ? "aktualisiert" : "unverändert", kurz);
