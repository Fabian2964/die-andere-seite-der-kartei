import { standText, ueberfaellig, zuAlt } from "./aktuell.js";
import { baueKarte } from "./karte.js";
import { baueVerzeichnis, inDerNaehe, lesbar, vorschlaege } from "./suche.js";

const BIOGRAFIEN = "https://frankfurt.de/frankfurt-entdecken-und-erleben/stadtportrait/stadtgeschichte/stolpersteine/";
const HAEUSER_ZUERST = 6;
const $ = id => document.getElementById(id);
const zahl = n => n.toLocaleString("de-DE");
const menschen = n => n === 1 ? "1 Mensch" : `${zahl(n)} Menschen`;
const el = (name, eigenschaften = {}, ...kinder) => {
  const e = Object.assign(document.createElement(name), eigenschaften);
  e.append(...kinder.filter(k => k !== null && k !== undefined));
  return e;
};
const knopf = (text, klick, klasse = "") => el("button", { type: "button", textContent: text, className: klasse, onclick: klick });

async function lade(datei) {
  const antwort = await fetch(datei);
  if (!antwort.ok) throw new Error(`${datei}: HTTP ${antwort.status}`);
  return antwort.json();
}

let verzeichnis, karte;

function zeigePerson(p) {
  const abweichend = p.h
    ? el("p", { className: "abweichung" }, el("strong", { textContent: "Andere Angabe der zweiten Quelle: " }), p.h.join("; "))
    : null;
  return el("li", { className: "person" },
    el("h4", { textContent: p.n }),
    el("p", { textContent: p.z.length ? lesbar(p.z) : "Zum Schicksal nennt die Wikipedia noch nichts." }),
    abweichend,
    p.b ? el("a", { href: BIOGRAFIEN + p.b, rel: "noopener", textContent: "Biografie bei der Stadt Frankfurt", ariaLabel: `Biografie bei der Stadt Frankfurt: ${p.n}` }) : null);
}

function zeigeHaus(haus) {
  const weit = haus.entfernung === undefined ? null : el("span", { textContent: `${zahl(Math.round(haus.entfernung / 10) * 10)} m` });
  return el("article", { className: "karte haus" },
    el("h3", {}, haus.adresse, weit),
    el("ul", {}, ...haus.personen.map(zeigePerson)));
}

function zeigeErgebnis({ titel, unterzeile, haeuser, hinweis, alle = false, ziel }) {
  const leute = haeuser.flatMap(h => h.personen), tot = leute.filter(p => p.t).length;
  const satz = [`${menschen(leute.length)} an ${haeuser.length === 1 ? "einer Adresse" : `${haeuser.length} Adressen`}.`];
  if (tot) satz.push(tot === leute.length && tot > 1 ? "Für alle nennen beide Quellen den Tod in der NS-Zeit oder an ihren Folgen." : `Für ${tot === 1 ? "einen Menschen" : zahl(tot)} nennen beide Quellen den Tod in der NS-Zeit oder an ihren Folgen.`);
  const sichtbar = alle ? haeuser : haeuser.slice(0, HAEUSER_ZUERST);
  const kopf = el("h2", { textContent: titel, tabIndex: -1 });
  $("ergebnis").replaceChildren(kopf, ...[
    unterzeile && el("p", { className: "hinweis", textContent: unterzeile }),
    el("p", { className: "summe", textContent: satz.join(" ") }),
    ...sichtbar.map(zeigeHaus),
    sichtbar.length < haeuser.length && knopf(`Alle ${haeuser.length} Adressen zeigen`, () => {
      zeigeErgebnis({ titel, unterzeile, haeuser, hinweis, alle: true });
      $("ergebnis").querySelectorAll(".haus h4")[sichtbar.flatMap(h => h.personen).length]?.scrollIntoView({ block: "center" });
    }, "breit"),
    hinweis && el("p", { className: "hinweis", textContent: hinweis }),
    el("p", { className: "hinweis" }, el("a", { href: "#akte", textContent: "Gibt es eine Entschädigungsakte? So suchen Sie danach" })),
  ].filter(Boolean));
  karte.zeige(haeuser.filter(h => h.punkt).map(h => h.id));
  if (ziel) {
    const i = leute.indexOf(ziel);
    const eintrag = $("ergebnis").querySelectorAll(".person")[i];
    eintrag?.classList.add("gesucht");
    eintrag?.scrollIntoView({ block: "center" });
  }
}

const merke = (art, id) => history.replaceState(null, "", `#${art}=${id}`);

function zeigeStrasse(strasse, person) {
  merke("strasse", strasse.id);
  $("eingabe").value = strasse.name;
  const n = strasse.offen;
  zeigeErgebnis({
    titel: strasse.name, unterzeile: strasse.stadtteile.join(", "), haeuser: strasse.haeuser, ziel: person, alle: !!person,
    hinweis: n ? `${n === 1 ? "Ein weiterer Eintrag steht" : `${n} weitere Einträge stehen`} nur in einer der beiden Quellen und ${n === 1 ? "fehlt" : "fehlen"} hier.` : "",
  });
}

function zeigeStadtteil(teil) {
  merke("stadtteil", teil.id);
  $("eingabe").value = teil.name;
  const imTeil = s => s.haeuser.flatMap(h => h.personen).filter(p => p.s === teil.name).length;
  const liste = teil.strassen.map(s => ({ s, n: imTeil(s) })).sort((a, b) => b.n - a.n || a.s.name.localeCompare(b.s.name, "de"));
  const punkte = teil.strassen.flatMap(s => s.haeuser).filter(h => h.punkt && h.personen.some(p => p.s === teil.name));
  const reihen = liste.map(({ s, n }) => el("li", {}, knopf(s.name, () => { zeigeStrasse(s); springe(); }), el("span", { textContent: zahl(n) })));
  const ul = el("ul", { className: "karte strassen" }, ...reihen.slice(0, 12));
  $("ergebnis").replaceChildren(
    el("h2", { textContent: teil.name, tabIndex: -1 }),
    el("p", { className: "summe", textContent: `${menschen(teil.anzahl)} in ${liste.length === 1 ? "einer Straße" : `${liste.length} Straßen`}. Wählen Sie eine Straße.` }),
    ul);
  if (reihen.length > 12) {
    const mehr = knopf(`Alle ${reihen.length} Straßen zeigen`, () => { ul.append(...reihen.slice(12)); mehr.remove(); reihen[12].firstChild.focus(); }, "breit");
    $("ergebnis").append(mehr);
  }
  karte.zeige(punkte.map(h => h.id));
}

const springe = () => $("ergebnis").querySelector("h2")?.focus();

function waehle({ art, e }) {
  schliesse();
  if (art === "strasse") zeigeStrasse(e);
  else if (art === "stadtteil") zeigeStadtteil(e);
  else zeigeStrasse(verzeichnis.strassen.find(s => s.haeuser.some(h => h.personen.includes(e))), e);
}

// Eingabefeld mit Vorschlägen, bedienbar mit Pfeiltasten.
let treffer = [], aktiv = -1;
function schliesse() {
  treffer = []; aktiv = -1;
  $("vorschlaege").hidden = true;
  $("eingabe").setAttribute("aria-expanded", "false");
  $("eingabe").removeAttribute("aria-activedescendant");
}
function markiere(i) {
  aktiv = i;
  [...$("vorschlaege").children].forEach((li, j) => li.setAttribute("aria-selected", String(j === i)));
  if (i >= 0) $("eingabe").setAttribute("aria-activedescendant", `v${i}`);
  else $("eingabe").removeAttribute("aria-activedescendant");
}
function schlageVor() {
  treffer = vorschlaege(verzeichnis, $("eingabe").value);
  $("vorschlaege").replaceChildren(...treffer.map((t, i) => {
    const neben = t.art === "person" ? t.e.a : t.art === "stadtteil" ? `Stadtteil, ${menschen(t.e.anzahl)}` : menschen(t.e.anzahl);
    const li = el("li", { id: `v${i}`, role: "option" }, el("span", { textContent: t.e.name ?? t.e.n }), el("small", { textContent: neben }));
    li.addEventListener("pointerdown", e => e.preventDefault());
    li.addEventListener("click", () => { waehle(t); springe(); });
    return li;
  }));
  markiere(-1);
  $("vorschlaege").hidden = !treffer.length;
  $("eingabe").setAttribute("aria-expanded", String(!!treffer.length));
}
function melde(titel, text) {
  $("ergebnis").replaceChildren(el("h2", { textContent: titel, tabIndex: -1 }), el("p", { textContent: text }));
}

function bediene() {
  const feld = $("eingabe");
  feld.addEventListener("input", schlageVor);
  feld.addEventListener("focus", () => feld.select());
  feld.addEventListener("blur", schliesse);
  feld.addEventListener("keydown", e => {
    if (e.key === "Escape") return schliesse();
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !treffer.length) return;
    e.preventDefault();
    markiere((aktiv + (e.key === "ArrowDown" ? 1 : aktiv < 0 ? 0 : -1) + treffer.length) % treffer.length);
  });
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const wahl = treffer[Math.max(aktiv, 0)] ?? vorschlaege(verzeichnis, feld.value)[0];
    if (wahl) { waehle(wahl); springe(); }
    else if (feld.value.trim()) {
      schliesse();
      melde("Kein Eintrag gefunden", `Zu „${feld.value.trim()}“ steht hier niemand. Das heißt nicht, dass dort niemand verfolgt wurde: Erfasst sind nur Menschen mit einem Stolperstein in Frankfurt, die in beiden Quellen stehen.`);
    }
  });
  $("naehe").addEventListener("click", () => {
    if (!navigator.geolocation) return melde("Standort nicht verfügbar", "Bitte geben Sie eine Straße ein.");
    melde("Standort wird ermittelt", "Er bleibt auf Ihrem Gerät.");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const haeuser = inDerNaehe(verzeichnis.haeuser, [coords.latitude, coords.longitude]);
      if (!haeuser.length) return melde("Nichts in Ihrer Nähe", "Im Umkreis von 1,5 Kilometern ist keine Adresse verzeichnet. Dieser Prototyp umfasst nur Frankfurt am Main.");
      feld.value = "";
      history.replaceState(null, "", location.pathname);
      zeigeErgebnis({ titel: "In Ihrer Nähe", unterzeile: "Luftlinie. Adressen ohne Koordinaten fehlen.", haeuser });
      springe();
    }, () => melde("Standort nicht freigegeben", "Bitte geben Sie eine Straße ein."), { maximumAge: 0, timeout: 15_000 });
  });
}

function zeigeQuellen(quellen, werte, auswertung) {
  $("quellen").replaceChildren(...quellen.map(q => el("li", {},
    el("a", { href: q.url, rel: "noopener", textContent: q.name }), `. ${q.zweck} Stand ${standText(q.stand)}. Lizenz: `,
    q.lizenz.status === "nur Abgleich" ? q.lizenz.name : el("a", { href: q.lizenz.url, rel: "noopener", textContent: q.lizenz.name }), ".")));
  $("warnung").hidden = !(quellen.some(q => q.rolle === "Hauptdaten" && zuAlt(q)) || ueberfaellig(werte.pruefenBis));
  const stand = id => standText(quellen.find(q => q.id === id).stand), a = auswertung;
  $("abgleichText").append(el("strong", { textContent: "Zwei Quellen. " }),
    `Die Listen der Wikipedia (${zahl(a.wikipedia)} Einträge, Stand ${stand("wikipedia")}) wurden automatisch mit der Gesamtliste der Initiative Stolpersteine Frankfurt (${zahl(a.liste)} Menschen, Stand ${stand("initiative")}) verglichen, nach Name, Adresse und Geburtsdatum. ${zahl(a.bestaetigt)} Menschen stehen in beiden und erscheinen hier. Bei ${zahl(a.ohneAbweichung)} von ihnen fand der Vergleich keine Abweichung. Es fehlen ${zahl(a.nurWikipedia)} Einträge, die nur die Wikipedia nennt, darunter Stolperschwellen und noch nicht verlegte Steine, und ${zahl(a.nurListe)} Menschen, die nur in der Liste stehen, darunter Säuglinge von Zwangsarbeiterinnen in der Kostheimer Straße 9.`);
}

function zeigeZahlen(auswertung, { werte }) {
  $("anzahl").textContent = zahl(auswertung.bestaetigt);
  $("tageSumme").textContent = zahl(auswertung.deportierteAnDiesenTagen);
  const groesster = auswertung.deportationstage[0].anzahl;
  $("tage").replaceChildren(...[...auswertung.deportationstage].sort((a, b) => a.tag.localeCompare(b.tag)).map(t => {
    const balken = el("span", { className: "strich" });
    balken.style.width = `${t.anzahl / groesster * 100}%`;
    return el("li", {}, el("span", {}, el("strong", { textContent: standText(t.tag) }), t.ziel ? ` nach ${t.ziel}` : ""), el("span", { className: "bahn", ariaHidden: "true" }, balken), el("span", { className: "wert", textContent: zahl(t.anzahl) }));
  }));
  const gesamt = werte.antraege.wert;
  $("antraege").textContent = zahl(gesamt);
  const teile = [["zuerkannt", "zuerkannt"], ["abgelehnt", "abgelehnt"], ["sonstige", "anders erledigt, etwa zurückgezogen"]];
  $("anteile").replaceChildren(...teile.map(([k]) => { const s = el("span", { className: k }); s.style.flexGrow = werte[k].wert; return s; }));
  $("legende").replaceChildren(...teile.map(([k, text]) => el("div", { className: k }, el("dt", { textContent: text }), el("dd", { textContent: `${Math.round(werte[k].wert / gesamt * 100)} %` }))));
  $("haft").textContent = `${werte.haftmonat.wert} DM`;
  $("haftjahr").textContent = `${zahl(werte.haftmonat.wert * 12)} DM`;
  $("akten").textContent = zahl(werte.akten.wert);
}

function ausAdresse() {
  const [art, id] = decodeURIComponent(location.hash.slice(1)).split("=");
  const e = art === "strasse" ? verzeichnis.strassen.find(s => s.id === id) : art === "stadtteil" ? verzeichnis.stadtteile.find(s => s.id === id) : null;
  if (e) waehle({ art, e });
  return !!e;
}

try {
  const [personen, auswertung, quellen, werte, kacheln] = await Promise.all(["daten/personen.json", "daten/auswertung.json", "daten/quellen.json", "daten/werte.json", "karte/kacheln.json"].map(lade));
  verzeichnis = baueVerzeichnis(personen, auswertung.offeneAdressen);
  zeigeZahlen(auswertung, werte);
  zeigeQuellen(quellen, werte, auswertung);
  const mitPunkt = verzeichnis.haeuser.filter(h => h.punkt);
  $("ohnePunkt").textContent = `Für ${zahl(verzeichnis.haeuser.length - mitPunkt.length)} von ${zahl(verzeichnis.haeuser.length)} Adressen fehlen Koordinaten.`;
  karte = baueKarte($("svg"), kacheln, mitPunkt, haus => { zeigeStrasse(verzeichnis.strassen.find(s => s.id === haus.strasse), haus.personen[0]); });
  $("gross").onclick = () => karte.zoome(0.5);
  $("klein").onclick = () => karte.zoome(2);
  $("ganz").onclick = () => karte.ganz();
  const groesste = [...verzeichnis.strassen].sort((a, b) => b.anzahl - a.anzahl).slice(0, 5);
  $("einstieg").append(...groesste.map(s => knopf(s.name, () => { zeigeStrasse(s); springe(); })));
  bediene();
  window.addEventListener("hashchange", ausAdresse);
  if (!ausAdresse()) zeigeStart();
  document.documentElement.dataset.bereit = "1";
} catch (fehler) {
  console.error(fehler);
  $("ergebnis").replaceChildren(el("p", { textContent: "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu." }));
}

function zeigeStart() {
  const teile = [...verzeichnis.stadtteile].sort((a, b) => b.anzahl - a.anzahl);
  $("ergebnis").replaceChildren(
    el("h2", { textContent: "Oder nach Stadtteil", tabIndex: -1 }),
    el("ul", { className: "karte strassen" }, ...teile.slice(0, 8).map(t => el("li", {}, knopf(t.name, () => { zeigeStadtteil(t); springe(); }), el("span", { textContent: zahl(t.anzahl) })))),
    el("p", { className: "hinweis", textContent: `Dazu ${teile.length - 8} weitere Stadtteile, zu finden über die Suche.` }));
}

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) {
  new ResizeObserver(() => parent.postMessage({ typ: "opfer-kartei:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);
}
