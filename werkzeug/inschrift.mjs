// Zerlegt die Inschrift eines Stolpersteins, wie sie Wikidata oder Wikipedia wiedergeben. Ohne Netz, damit testbar.
import { falte } from "../docs/suche.js";

const KLEIN = new Set("in im am an auf aus den der die das dem des von vom nach bei mit vor zum zur und seit bis ist wegen als deportiert ermordet verhaftet interniert verschollen eingewiesen verlegt tot unbekannt gelebt entlassen befreit überlebt versteckt geflohen hingerichtet erschossen enthauptet emigriert ausgewiesen abgeschoben entrechtet gedemütigt gedemütigt/entrechtet verurteilt verweigert wohnte verfolgt inhaftiert misshandelt denunziert gestorben besetzten jahre alt jungen jüdische".split(" "));
const GROSS = new Set("KZ USA KPD SPD SAP SAJ KJVD UG SA SS T4 IX VII VIII III II IV VI XI UDSSR ČSR UDSSR BRD DDR RAD AEG DP NS NSDAP KJV RSHA SOE".split(" "));
const ANFANG = /(?<!für\s|mehrmals\s|[‚'„"´′]|\/\s?|den\s|vor\s|der\s|auf\s|zur\s|nach\s)(?=(?:für tot erklärt|flucht|deportiert|ermordet|ermodet|verhaftet|interniert|eingewiesen|verschollen|ausgewiesen|abgeschoben|hingerichtet|enthauptet|erschossen|befreit|überlebt|versteckt|emigriert|geflohen|inhaftiert|gedemütigt|entrechtet|zwangsarbeit|schicksal unbekannt|im widerstand|tot|gestorben|weiterdeportiert|berufsverbot|kindertransport|mit hilfe|vor deportation|[‚'„"´′]?schutzhaft|[‚'„"´′]?polenaktion)(?![\p{L}]))/giu;
const TOD = /(?<!\p{L})(?:ermordet|ermodet|tot|tod|freitod|hingerichtet|enthauptet|gehenkt|erschossen|gestorben|verstorben|verschollen|ertrunken|selbstmord|suizid|umgekommen|für tot erklärt)(?!\p{L})/iu;

// Berliner Inschriften liegen in Großbuchstaben vor. Nur die Schreibweise ändert sich, nicht der Wortlaut.
export function schreibung(text) {
  if (/\p{Ll}/u.test(text)) return text;
  return text.replace(/[\p{L}\d/.]+/gu, wort => {
    if (GROSS.has(wort)) return wort;
    const klein = wort.toLowerCase();
    if (KLEIN.has(klein)) return klein;
    return klein.replace(/(^|\/)(\p{L})/gu, (_, vor, b) => vor + b.toUpperCase());
  });
}

const gross = t => t.replace(/^\p{Ll}/u, b => b.toUpperCase());

// Liefert { geb, zeilen, tod }. zeilen beginnt mit Geburtsname und Jahrgang, dann folgt der Wortlaut.
export function liesInschrift(roh, name = "") {
  let text = (roh ?? "").replace(/^\ufeff/, "").replace(/\s+/g, " ").replace(/J\.\s?G\./gi, "JG.").trim();
  const jg = /(?:\bJ[GC]\.?|J[GC]\.)\s*(\d{4})\b/i.exec(text), gebDatum = jg ? null : /\bgeb\.\s*((?:\d{1,2}\.\s?\d{1,2}\.\s?)?(\d{4}))\b/i.exec(text);
  const fund = jg ?? gebDatum;
  const zeilen = [];
  let rest;
  if (fund) {
    const vorne = text.slice(0, fund.index), maedchen = /\bgeb\.?\s*(\p{L}[\p{L}\s.'-]*)$/iu.exec(vorne.trim());
    if (maedchen) zeilen.push(`geb. ${schreibung(maedchen[1].trim())}`);
    zeilen.push(jg ? `Jg. ${jg[1]}` : `geb. ${gebDatum[1]}`);
    rest = text.slice(fund.index + fund[0].length);
  } else {
    // Ohne Jahrgang: alles hinter dem letzten Namensteil.
    rest = text.replace(/^hier\s+\p{L}+\s*/iu, "");
    const teile = falte(name).split(/\s+/).filter(t => t.length > 1), woerter = rest.split(" ");
    let i = 0;
    while (i < woerter.length && (teile.includes(falte(woerter[i]).trim()) || /^dr\.$/i.test(woerter[i]))) i++;
    if (i) rest = woerter.slice(i).join(" ");
  }
  rest = schreibung(rest.trim()).replace(/\s*\?{2,}/g, " ???").replace(/\s+([,.;])/g, "$1");
  for (const teil of rest.split(ANFANG)) {
    const t = teil.trim().replace(/^[,;–-]\s*|[,;]$/g, "").trim();
    if (t && !/^[?.\s]+$/.test(t)) zeilen.push(gross(t));
  }
  return { geb: jg?.[1] ?? gebDatum?.[2] ?? null, zeilen, tod: TOD.test(rest) && !/überlebt/i.test(rest) };
}

const ZIELE = [["Theresienstadt", /theresienstadt/i], ["Auschwitz", /auschwitz/i], ["Minsk", /minsk/i], ["Riga", /riga/i], ["Kaunas", /kaunas|kowno/i], ["Litzmannstadt (Łódź)", /[łl]ód[zź]|[łl]odz|litzmannstadt/i], ["Raasiku", /raasiku|reval/i], ["Piaski", /piaski/i], ["Treblinka", /treblinka/i], ["Sobibor", /sobib/i], ["Warschau", /warschau/i], ["Trawniki", /trawniki/i], ["Izbica", /izbica/i]];

// Erste genannte Deportation: { tag oder null, jahr, ziel oder null }.
export function deportation(zeilen) {
  const i = zeilen.findIndex(z => /^deportiert/i.test(z));
  if (i < 0) return null;
  const m = /^deportiert\s+(?:am\s+)?(?:(\d{1,2})\.\s?(\d{1,2})\.\s?)?(\d{4})\b(.*)$/i.exec(zeilen[i]);
  if (!m) return null;
  // Nur der Ort bis zur nächsten Jahreszahl gehört zu dieser Deportation. „Ermordet in …“ folgt oft direkt.
  const ort = m[4].split(/\d{4}/)[0] || "";
  const finde = text => ZIELE.map(([n, r]) => [n, text.search(r)]).filter(([, p]) => p >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  const ziel = finde(ort) ?? (!m[4].trim() && /^ermordet\b.* in /i.test(zeilen[i + 1] ?? "") ? finde(zeilen[i + 1]) : null);
  return { tag: m[1] ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null, jahr: m[3], ziel };
}
