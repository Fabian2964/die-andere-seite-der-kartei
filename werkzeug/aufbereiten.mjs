// Macht aus dem Abgleich die Dateien, die die Seite lädt. Ohne Netz, damit testbar.
import { daten } from "./wiki.mjs";
import { langeStrasse } from "../docs/suche.js";

const deutsch = d => `${Number(d.slice(8))}.${Number(d.slice(5, 7))}.${d.slice(0, 4)}`;
const LANG = "https://frankfurt.de/frankfurt-entdecken-und-erleben/stadtportrait/stadtgeschichte/stolpersteine/";

// Wer 110 Jahre alt sein könnte und dessen Tod in der NS-Zeit nicht verzeichnet ist, könnte noch leben:
// Von diesen Menschen zeigt die Seite nur das Geburtsjahr.
export const koennteLeben = (geb, tod, jahr) => !tod && !!geb && Number(geb.slice(0, 4)) >= jahr - 110;

// Offensichtliche Schreibfehler in Ortsnamen und leere Platzhalter der Wikipedia. Angaben zur Person bleiben unverändert.
const glaette = z => z.replace(/Theriesenstadt/g, "Theresienstadt").replace(/Depoeriert/g, "Deportiert").replace(/Entrechtettot/g, "Entrechtet, tot")
  .replace(/\?+\.\s*\?+\.\s*(?=\d{4})/g, "").replace(/0?\?+\.\s*(\d{1,2})\.\s*(?=\d{4})/g, "$1/").replace(/^(deportiert)(?: am)?\s*\?$/i, "$1").replace(/(\d{4})(?=[A-Za-zÄÖÜ])/g, "$1, ");

export function zeilen(eintrag) {
  const [erste = "", ...rest] = eintrag.zeilen.filter(z => !/^hier wohnte:?$/i.test(z));
  // Die erste Zeile wiederholt den Namen. Ein Geburtsname dahinter bleibt stehen.
  const geborene = /\bgeb(?:\.|oren)\s*[A-ZÄÖÜ].*$/.exec(erste)?.[0];
  const kopf = /\d/.test(erste) ? [erste] : geborene ? [geborene] : [];
  return [...kopf, ...rest].map(glaette).filter(z => !/^(geb\.\s*)?[?\s.;]*$/.test(z));
}

export function person(t, jahr) {
  const { wiki: w, liste: l } = t, hinweise = [];
  const schutz = koennteLeben(l.geb ?? w.geb, l.tod, jahr) || (w.geb < "1945-05-09" && koennteLeben(w.geb, l.tod, jahr));
  const kurz = text => schutz ? text.replace(/\d{1,2}\s*\.\s*(?:\d{1,2}\s*(?:[.,]|\s)|[A-Za-zä]+\s*\.?)\s*(?=\d{4})/g, "").replace(/(?:\d{1,2}\.){2}(\d\d)$/, "19$1") : text;
  for (const a of t.abweichung) {
    if (a === "name") hinweise.push(`Name: ${l.name.replace(/\s+/g, " ")}`);
    if (a === "geburt") hinweise.push(schutz && l.geb?.slice(0, 4) === w.geb?.slice(0, 4) ? "anderer Geburtstag im selben Jahr" : `Geburt: ${kurz(l.geboren)}`);
    if (a === "adresse") hinweise.push(`Adresse: ${l.adresse.replace(/\s+/g, " ")}`);
    if (a === "tod") hinweise.push(`Todestag: ${l.tod}`);
    if (a === "todfehlt") hinweise.push(/\d/.test(l.tod) ? `Tod: ${l.tod}` : "Tod in der NS-Zeit, Datum unbekannt");
    if (a === "todnurwiki") hinweise.push("kein Tod in der NS-Zeit verzeichnet");
  }
  // Nur die Geburtszeile wird gekürzt, die übrigen Daten gehören zur Verfolgung.
  let gekuerzt = false;
  const text = zeilen(w).filter(z => !(w.geb > "1945-05-09" && daten(z).includes(w.geb))).filter(z => z !== w.name && (!/^geb\. [A-Z]/.test(z) || !w.name.includes(z))).map(z => {
    if (gekuerzt || !(daten(z).includes(w.geb) || /\bgeb/i.test(z))) return z;
    const neu = kurz(z);
    gekuerzt = neu !== z;
    return neu;
  });
  return {
    n: w.name, a: langeStrasse(w.adresse), s: w.stadtteil, z: text,
    ...(w.punkt && { p: w.punkt.map(x => Math.round(x * 1e5) / 1e5) }),
    ...(w.link?.startsWith(LANG) && { b: w.link.slice(LANG.length) }),
    ...(t.verlegt && { v: deutsch(t.verlegt) }),
    ...(t.tot && { t: 1 }),
    ...(hinweise.length && { h: hinweise }),
  };
}

const ZIELE = { Theresienstadt: /theresienstadt/i, Minsk: /minsk/i, Kaunas: /kaunas|kowno/i, "Litzmannstadt (Łódź)": /łódź|lodz|lódz|litzmannstadt/i };

export function auswertung({ treffer, nurWiki, nurListe }, wikiAnzahl, listeAnzahl) {
  const offen = {};
  for (const w of nurWiki) offen[langeStrasse(w.adresse)] = (offen[langeStrasse(w.adresse)] ?? 0) + 1;
  const tage = Map.groupBy(treffer.flatMap(t => t.deportiert.map(tag => ({ tag, t }))), e => e.tag);
  const groesste = [...tage].sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b)).slice(0, 6);
  return {
    wikipedia: wikiAnzahl, liste: listeAnzahl, bestaetigt: treffer.length,
    ohneAbweichung: treffer.filter(t => !t.abweichung.length).length,
    tot: treffer.filter(t => t.tot).length,
    nurWikipedia: nurWiki.length, nurListe: nurListe.length,
    // Das Ziel steht nur da, wenn es beide Quellen bei den meisten Menschen dieses Tages nennen.
    deportationstage: groesste.map(([tag, e]) => ({
      tag, anzahl: e.length,
      ziel: Object.keys(ZIELE).find(z => e.filter(({ t }) => ZIELE[z].test(t.wiki.zeilen.join(" ")) && ZIELE[z].test(t.liste.schicksal)).length > e.length / 2) ?? null,
    })),
    deportierteAnDiesenTagen: new Set(groesste.flatMap(([, e]) => e.map(x => x.t))).size,
    offeneAdressen: offen,
  };
}
