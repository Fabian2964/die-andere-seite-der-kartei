// Gleicht die Einträge der Wikipedia mit der Gesamtliste der Initiative Person für Person ab.
import { anschrift, falte } from "../docs/suche.js";
import { daten, geburt } from "./wiki.mjs";

const TITEL = new Set(["dr", "prof", "rabbiner", "pater", "sj", "von", "geb", "med", "jur"]);
export const namensteile = name => new Set(falte(name.replace(/\bgeb\. .*/, "")).split(/\s+/).filter(t => t && !TITEL.has(t)));

const TOD = /ermordet|ermodet|\btote?\b|\btod(?:esdatum)?\b|verschollen|suizid|gestorben|verstorben|hingerichtet|erschossen|umgekommen|selbstmord/i;
const starb = p => !!p.tod && !/überlebt/i.test(p.tod);

function vergleicheGeburt(a, b) {
  if (!a || !b) return "offen";
  if (a.length === 10 && b.length === 10) return a === b ? "gleich" : "anders";
  return a.slice(0, 4) === b.slice(0, 4) ? "jahr" : "anders";
}

// nurJahrgang: Die zweite Liste kennt nur Namen, Adresse und höchstens das Geburtsjahr.
export function gleicheAb(wiki, liste, { nurJahrgang = false } = {}) {
  const L = liste.map(p => ({ ...p, teile: namensteile(p.name), nachname: namensteile(p.name.split(",")[0]), ort: anschrift(p.adresse), geb: daten(p.geboren)[0] ?? /\d{4}/.exec(p.geboren)?.[0] ?? null }));
  const W = wiki.map(w => ({ ...w, teile: namensteile(w.name), ort: anschrift(w.adresse), geb: geburt(w.zeilen) }));
  const paare = [], jeTeil = new Map();
  L.forEach((p, j) => p.teile.forEach(t => jeTeil.has(t) ? jeTeil.get(t).push(j) : jeTeil.set(t, [j])));
  W.forEach((w, i) => [...new Set([...w.teile].flatMap(t => jeTeil.get(t) ?? []))].sort((a, b) => a - b).forEach(j => {
    const p = L[j];
    const gemeinsam = [...w.teile].filter(t => p.teile.has(t)).length;
    if (!gemeinsam) return;
    const strasse = w.ort.strasse === p.ort.strasse, haus = strasse && w.ort.nummer === p.ort.nummer;
    const geb = vergleicheGeburt(w.geb, p.geb);
    const nachname = [...p.nachname].some(t => w.teile.has(t));
    const vollerName = gemeinsam >= 2 && nachname;
    if (!((vollerName && (strasse || geb === "gleich")) || (strasse && geb === "gleich") || (nurJahrgang && nachname && haus && geb === "jahr"))) return;
    const punkte = 4 * Math.min(gemeinsam, 3) + { gleich: 5, jahr: 2, offen: 0, anders: -4 }[geb] + (haus ? 3 : strasse ? 1 : 0);
    paare.push({ i, j, punkte, geb, haus, strasse, vollerName });
  }));
  paare.sort((a, b) => b.punkte - a.punkte || a.i - b.i || a.j - b.j);
  const vonW = new Map(), vonL = new Map();
  for (const p of paare) if (!vonW.has(p.i) && !vonL.has(p.j)) { vonW.set(p.i, p); vonL.set(p.j, p); }

  const treffer = [...vonW.values()].sort((a, b) => a.i - b.i).map(p => {
    const w = W[p.i], l = L[p.j], abweichung = [];
    if (!p.vollerName) abweichung.push("name");
    // Unmögliche Daten wie „24.0.1881“ gelten als Abweichung, sobald die Liste einen gültigen Tag nennt.
    const unmoeglich = l.geb?.length === 10 && w.zeilen.some(z => /\bgeb/i.test(z) && /\d\.\s*0+\.\s*\d{4}/.test(z));
    if (p.geb === "anders" || unmoeglich) abweichung.push("geburt");
    if (!p.haus) abweichung.push("adresse");
    const todZeilen = w.zeilen.filter(z => TOD.test(z)), todListe = daten(l.tod)[0];
    const todWiki = todZeilen.flatMap(daten).filter(d => d !== w.geb);
    if (nurJahrgang) { /* kein Vergleich möglich */ }
    else if (todListe && todWiki.length && !todWiki.includes(todListe)) abweichung.push("tod");
    else if (starb(l) && !todZeilen.length) abweichung.push("todfehlt");
    else if (!starb(l) && todWiki.some(d => d < "1945-05-09")) abweichung.push("todnurwiki");
    const inListe = new Set(daten(l.schicksal));
    return {
      wiki: w, liste: l, abweichung,
      geburtOffen: p.geb === "offen",
      tot: starb(l) && todZeilen.length > 0,
      // Tage, die beide Quellen für diese Person im Zusammenhang mit einer Deportation nennen.
      deportiert: w.zeilen.some(z => /deport/i.test(z)) ? [...new Set(w.zeilen.flatMap(daten))].filter(d => inListe.has(d) && d >= "1941-10" && d < "1945-05") : [],
      verlegt: w.verlegt && w.verlegt === daten(l.verlegt)[0] ? w.verlegt : null,
    };
  });
  return { treffer, nurWiki: W.filter((_, i) => !vonW.has(i)), nurListe: L.filter((_, j) => !vonL.has(j)) };
}
