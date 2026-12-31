import { standText, ueberfaellig, zuAlt } from "./aktuell.js";
import { baueKarte } from "./karte.js";
import { meter } from "./geo.js";
import { anDiesemTag, geburtsname, haushalte, kurz } from "./leben.js";
import { STAEDTE } from "./staedte.js";
import { baueVerzeichnis, inDerNaehe, lesbar, vorschlaege } from "./suche.js";

const HAEUSER_ZUERST = 6;
const STADTNAMEN = STAEDTE.map(s => s.name).join(", ").replace(/, ([^,]*)$/, " und $1");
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

let verzeichnis, karte, stadt, quellen, werte, auswertungen;

// Das Suchfeld ist sofort bedienbar. Was vor dem Laden eingegeben wird, wartet hierauf.
let fertig;
const startklar = new Promise(weiter => { fertig = weiter; });

// Jede Stadt wird einmal geladen: die gewählte sofort, die übrigen, sobald jemand sucht.
const geladen = new Map(), bereit = new Map();
function holeStadt(s) {
  if (!geladen.has(s.id)) geladen.set(s.id, lade(`daten/${s.datei}.json`).then(personen => {
    const v = Object.assign(baueVerzeichnis(personen, auswertungen.get(s.id).offeneAdressen, s.gleichnamige), { stadt: s });
    bereit.set(s.id, v);
    return v;
  }).catch(fehler => { geladen.delete(s.id); throw fehler; }));
  return geladen.get(s.id);
}
const alleStaedte = () => Promise.allSettled(STAEDTE.map(holeStadt));
const durchsuchbar = () => [verzeichnis, ...STAEDTE.map(s => bereit.get(s.id)).filter(v => v && v !== verzeichnis)];

function zeigePerson(p, offen) {
  const abweichend = p.h
    ? el("p", { className: "abweichung" }, el("strong", { textContent: "Andere Angabe der zweiten Quelle: " }), p.h.join("; "))
    : null;
  const li = el("li", { className: "person" }, el("details", { open: offen },
    el("summary", {}, el("h4", { textContent: p.n }), el("span", { textContent: kurz(p) })),
    el("p", { textContent: p.z.length ? lesbar(p.z) : "Zum Schicksal nennt die Quelle noch nichts." }),
    abweichend,
    p.b ? el("a", { href: stadt.linkBasis + p.b, rel: "noopener", textContent: stadt.linkText, ariaLabel: `${stadt.linkText}: ${p.n}` }) : null));
  eintraege.set(p, li);
  return li;
}
const eintraege = new WeakMap();

function zeigeHaus(haus, offen) {
  const weit = haus.entfernung === undefined ? null : el("span", { textContent: `${zahl(Math.round(haus.entfernung / 10) * 10)} m` });
  return el("article", { className: "karte haus" },
    el("h3", {}, haus.adresse, weit),
    ...haushalte(haus.personen).flatMap(({ name, personen }) => [
      personen.length > 1 && haus.personen.length > personen.length ? el("p", { className: "haushalt", textContent: `${personen.length} Menschen mit dem Namen ${name}` }) : null,
      el("ul", { className: personen.length > 1 && haus.personen.length > personen.length ? "gruppe" : "" }, ...personen.map(p => zeigePerson(p, offen))),
    ]).filter(Boolean));
}

function zeigeErgebnis({ titel, unterzeile, haeuser, hinweis, alle = false, ziel }) {
  const leute = haeuser.flatMap(h => h.personen), tot = leute.filter(p => p.t).length;
  const satz = [`${menschen(leute.length)} an ${haeuser.length === 1 ? "einer Adresse" : `${haeuser.length} Adressen`}.`];
  if (tot) satz.push(tot === leute.length && tot > 1 ? stadt.tod.alle : `Für ${tot === 1 ? "einen Menschen" : zahl(tot)} ${stadt.tod.rest}`);
  const offen = leute.length <= 2;
  const sichtbar = alle ? haeuser : haeuser.slice(0, HAEUSER_ZUERST);
  const kopf = el("h2", { textContent: titel, tabIndex: -1 });
  $("spalten").classList.remove("start");
  $("ergebnis").replaceChildren(kopf, ...[
    unterzeile && el("p", { className: "hinweis", textContent: unterzeile }),
    el("p", { className: "summe", textContent: satz.join(" ") }),
    ...sichtbar.map(h => zeigeHaus(h, offen)),
    sichtbar.length < haeuser.length && knopf(`Alle ${haeuser.length} Adressen zeigen`, () => {
      zeigeErgebnis({ titel, unterzeile, haeuser, hinweis, alle: true });
      $("ergebnis").querySelectorAll(".haus h4")[sichtbar.flatMap(h => h.personen).length]?.scrollIntoView({ block: "center" });
    }, "breit"),
    hinweis && el("p", { className: "hinweis", textContent: hinweis }),
    el("p", { className: "hinweis" }, el("a", { href: "#akte", textContent: "Gibt es eine Entschädigungsakte? So suchen Sie danach" })),
  ].filter(Boolean));
  karte.zeige(haeuser.filter(h => h.punkt).map(h => h.id));
  if (ziel) {
    const eintrag = eintraege.get(ziel);
    eintrag.classList.add("gesucht");
    eintrag.firstChild.open = true;
    eintrag.scrollIntoView({ block: "center" });
  }
}

const merke = (art, id) => history.replaceState(null, "", `${location.pathname}${stadt.id === STAEDTE[0].id ? "" : `?stadt=${stadt.id}`}#${art}=${id}`);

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
  $("spalten").classList.remove("start");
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

async function waehle({ art, e, stadt: wo = stadt }) {
  schliesse();
  if (wo !== stadt) try { await wechsle(wo); } catch (fehler) { console.error(fehler); return melde("Nicht geladen", LADEFEHLER); }
  if (art === "strasse") zeigeStrasse(e);
  else if (art === "stadtteil") zeigeStadtteil(e);
  else zeigeStrasse(verzeichnis.strassen.find(s => s.haeuser.some(h => h.personen.includes(e))), e);
}

// Eingabefeld mit Vorschlägen, bedienbar mit Pfeiltasten.
let treffer = [], aktiv = -1, gezeigt = "";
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
  gezeigt = $("eingabe").value;
  if (!verzeichnis) return;
  treffer = vorschlaege(durchsuchbar(), gezeigt);
  $("vorschlaege").replaceChildren(...treffer.map((t, i) => {
    const neben = [t.art === "person" ? t.e.a : t.art === "stadtteil" ? `${t.stadt.teil}, ${menschen(t.e.anzahl)}` : menschen(t.e.anzahl), t.stadt.name].join(" · ");
    const geb = t.art === "person" && geburtsname(t.e);
    const li = el("li", { id: `v${i}`, role: "option" }, el("span", { textContent: t.e.name ?? (geb ? `${t.e.n}, geb. ${geb}` : t.e.n) }), el("small", { textContent: neben }));
    li.addEventListener("pointerdown", e => e.preventDefault());
    li.addEventListener("click", async () => { await waehle(t); springe(); });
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
  feld.addEventListener("focus", async () => {
    feld.select();
    if (bereit.size === STAEDTE.length) return;
    await startklar;
    await alleStaedte();
    if (document.activeElement === feld && aktiv < 0 && feld.value && feld.value === gezeigt) schlageVor();
  });
  feld.addEventListener("blur", schliesse);
  feld.addEventListener("keydown", e => {
    if (e.key === "Escape") return schliesse();
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !treffer.length) return;
    e.preventDefault();
    markiere((aktiv + (e.key === "ArrowDown" ? 1 : aktiv < 0 ? 0 : -1) + treffer.length) % treffer.length);
  });
  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const text = feld.value.trim();
    if (!text) return;
    await startklar;
    // Was schon in der Liste steht, gilt. Sonst erst die übrigen Städte abwarten.
    let wahl = treffer[Math.max(aktiv, 0)] ?? vorschlaege(durchsuchbar(), text)[0];
    if (!wahl) {
      melde("Suche läuft", "Alle Städte werden durchsucht.");
      await alleStaedte();
      wahl = vorschlaege(durchsuchbar(), text)[0];
    }
    if (wahl) { await waehle(wahl); springe(); }
    else { schliesse(); zeigeLeer(text); }
  });
  $("naehe").addEventListener("click", async () => { await startklar; inMeinerNaehe(); });
}

function inMeinerNaehe() {
  if (!navigator.geolocation) return melde("Standort nicht verfügbar", "Bitte geben Sie eine Straße ein.");
  melde("Standort wird ermittelt", "Er bleibt auf Ihrem Gerät.");
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const hier = [coords.latitude, coords.longitude], [naechste] = [...STAEDTE].sort((a, b) => meter(hier, a.mitte) - meter(hier, b.mitte));
    if (naechste !== stadt && meter(hier, naechste.mitte) < 30_000) await wechsle(naechste);
    const haeuser = inDerNaehe(verzeichnis.haeuser, hier);
    if (!haeuser.length) return melde("Nichts in Ihrer Nähe", `Im Umkreis von 1,5 Kilometern ist keine Adresse verzeichnet. Dieser Prototyp umfasst ${STADTNAMEN}.`);
    $("eingabe").value = "";
    history.replaceState(null, "", location.pathname + location.search);
    zeigeErgebnis({ titel: "In Ihrer Nähe", unterzeile: "Luftlinie. Adressen ohne Koordinaten fehlen.", haeuser });
    springe();
  }, () => melde("Standort nicht freigegeben", "Bitte geben Sie eine Straße ein."), { maximumAge: 0, timeout: 15_000 });
}

// Kein Treffer ist kein Ende: Von hier geht es über den Standort oder den Stadtteil weiter.
function zeigeLeer(text) {
  melde("Kein Eintrag gefunden", `Zu „${text}“ steht hier niemand. Das heißt nicht, dass dort niemand verfolgt wurde: Erfasst sind nur Menschen mit einem Stolperstein in ${STADTNAMEN}, die in beiden Quellen stehen.`);
  $("ergebnis").append(
    el("p", { textContent: "Vielleicht wohnte jemand gleich nebenan:" }),
    knopf("In meiner Nähe suchen", inMeinerNaehe, "breit"),
    ...stadtteilliste("h3"));
  $("ergebnis").querySelector("h2").focus();
}

function zeigeQuellen(auswertung) {
  const gemeinsam = quellen.filter(q => !STAEDTE.some(s => s.quellen.includes(q.id)) && (q.id !== "archiv" || stadt.id === "frankfurt") && !(q.id.startsWith("archiv-") && q.id !== `archiv-${stadt.id}`));
  $("quellen").replaceChildren(...[...stadt.quellen.map(id => quellen.find(q => q.id === id)), ...gemeinsam].map(q => el("li", {},
    el("a", { href: q.url, rel: "noopener", textContent: q.name }), `. ${q.zweck} Stand ${standText(q.stand)}. Lizenz: `,
    q.lizenz.status === "nur Abgleich" ? q.lizenz.name : el("a", { href: q.lizenz.url, rel: "noopener", textContent: q.lizenz.name }), ".")));
  $("warnung").hidden = !(quellen.some(q => stadt.quellen.includes(q.id) && zuAlt(q)) || ueberfaellig(werte.pruefenBis));
  const [q1, q2] = stadt.quellen.map(id => quellen.find(q => q.id === id)), a = auswertung;
  const text = stadt.id === "frankfurt"
    ? `Die Listen der Wikipedia (${zahl(a.wikipedia)} Einträge, Stand ${standText(q1.stand)}) wurden automatisch mit der Gesamtliste der Initiative Stolpersteine Frankfurt (${zahl(a.liste)} Menschen, Stand ${standText(q2.stand)}) verglichen, nach Name, Adresse und Geburtsdatum. ${zahl(a.bestaetigt)} Menschen stehen in beiden und erscheinen hier. Bei ${zahl(a.ohneAbweichung)} von ihnen fand der Vergleich keine Abweichung. Es fehlen ${zahl(a.nurWikipedia)} Einträge, die nur die Wikipedia nennt, darunter Stolperschwellen und noch nicht verlegte Steine, und ${zahl(a.nurListe)} Menschen, die nur in der Liste stehen, darunter Säuglinge von Zwangsarbeiterinnen in der Kostheimer Straße 9.`
    : `Verglichen wurden ${zahl(a.erste)} Einträge (${q1.name}, Stand ${standText(q1.stand)}) mit ${zahl(a.zweite)} Einträgen (${q2.name}, Stand ${standText(q2.stand)}), nach Name${a.jahrgangGeprueft ? ", Adresse und Geburtsjahr" : " und Adresse"}. ${zahl(a.bestaetigt)} Menschen stehen in beiden und erscheinen hier, ${zahl(a.ohneAbweichung)} davon ohne Abweichung. ${zahl(a.nurErste)} Einträge stehen nur in der ersten Quelle, ${zahl(a.nurZweite)} nur in der zweiten. Was zum Schicksal dasteht, ist der Wortlaut der Inschrift aus der ersten Quelle. ${a.jahrgangGeprueft ? "Diese Angaben wurden nur in einer Stichprobe mit der zweiten Quelle verglichen." : "Geburtsjahr und Schicksal nennt die zweite Quelle nicht, sie wurden nur in einer Stichprobe geprüft. Steine für Sinti und Roma, die keinen Namen tragen, ließen sich nicht zuordnen und fehlen deshalb."}`;
  $("abgleichText").replaceChildren(el("strong", { textContent: `Zwei Quellen für ${stadt.name}. ` }), text);
}

function zeigeTage(a) {
  const d = a.deportationen ?? { mitTag: true, groesste: a.deportationstage };
  const summe = a.deportierteAnDiesenTagen ?? d.groesste.reduce((n, t) => n + t.anzahl, 0);
  $("t-tage").textContent = d.mitTag ? `Sechs Tage, ${zahl(summe)} Menschen` : "Wohin die Menschen verschleppt wurden";
  $("tageText").textContent = (a.deportationen
    ? d.mitTag ? "Für so viele der Menschen auf dieser Seite nennt die Inschrift einen dieser sechs Tage als Beginn der Deportation." : `Bei ${zahl(d.genannt)} Menschen auf dieser Seite nennt die Inschrift eine Deportation mit Jahr. Das sind die sechs häufigsten ersten Ziele.`
    : "Für so viele der Menschen auf dieser Seite nennen beide Quellen einen dieser sechs Tage als Datum einer Deportation.") + " Tatsächlich waren es weit mehr: Nicht für alle liegt ein Stolperstein.";
  const groesster = d.groesste[0].anzahl, sortiert = [...d.groesste].sort((x, y) => x.tag.localeCompare(y.tag) || y.anzahl - x.anzahl);
  $("tage").replaceChildren(...sortiert.map(t => {
    const balken = el("span", { className: "strich" });
    balken.style.width = `${t.anzahl / groesster * 100}%`;
    return el("li", {}, el("span", {}, el("strong", { textContent: standText(t.tag) }), t.ziel ? ` nach ${t.ziel}` : ""), el("span", { className: "bahn", ariaHidden: "true" }, balken), el("span", { className: "wert", textContent: zahl(t.anzahl) }));
  }));
}

function zeigeArchiv() {
  $("schritte").replaceChildren(...stadt.archiv.map(([fett, ...rest]) => el("li", {}, el("strong", { textContent: fett }), " ", ...rest.map(r =>
    typeof r === "string" ? r.replace(/\{(\w+)\}/g, (_, k) => zahl(werte.werte[k].wert)) : el("a", { href: r[1], rel: "noopener", textContent: r[0] })))));
}

function zeigeZahlen({ werte }) {
  const gesamt = werte.antraege.wert;
  $("antraege").textContent = zahl(gesamt);
  const teile = [["zuerkannt", "zuerkannt"], ["abgelehnt", "abgelehnt"], ["sonstige", "anders erledigt, etwa zurückgezogen"]];
  $("anteile").replaceChildren(...teile.map(([k]) => { const s = el("span", { className: k }); s.style.flexGrow = werte[k].wert; return s; }));
  $("legende").replaceChildren(...teile.map(([k, text]) => el("div", { className: k }, el("dt", { textContent: text }), el("dd", { textContent: `${Math.round(werte[k].wert / gesamt * 100)} %` }))));
  $("haft").textContent = `${werte.haftmonat.wert} DM`;
  $("haftjahr").textContent = `${zahl(werte.haftmonat.wert * 12)} DM`;
}

function ausAdresse() {
  const [art, id] = decodeURIComponent(location.hash.slice(1)).split("=");
  const e = art === "strasse" ? verzeichnis.strassen.find(s => s.id === id) : art === "stadtteil" ? verzeichnis.stadtteile.find(s => s.id === id) : null;
  if (e) waehle({ art, e });
  return !!e;
}

// Lädt eine Stadt und baut Verzeichnis, Karte und Texte neu auf.
// Wechsel laufen nacheinander, damit bei schnellem Tippen der letzte gilt.
let kette = Promise.resolve();
const wechsle = neu => kette = kette.catch(() => {}).then(() => baueStadt(neu));
async function baueStadt(neu) {
  const auswertung = auswertungen.get(neu.id);
  const [neues, kacheln] = await Promise.all([holeStadt(neu), lade(`karte/kacheln-${neu.id}.json`)]);
  const erste = !stadt;
  stadt = neu;
  verzeichnis = neues;
  schliesse();
  if (!erste) $("eingabe").value = "";
  for (const k of $("staedte").children) k.setAttribute("aria-pressed", String(k.dataset.stadt === stadt.id));
  zeigeTage(auswertung);
  zeigeArchiv();
  zeigeQuellen(auswertung);
  const mitPunkt = verzeichnis.haeuser.filter(h => h.punkt), ohne = verzeichnis.haeuser.length - mitPunkt.length;
  $("ohnePunkt").textContent = ohne ? `Für ${zahl(ohne)} von ${zahl(verzeichnis.haeuser.length)} Adressen fehlen Koordinaten.` : "";
  const svg = $("svg").cloneNode(false);
  svg.setAttribute("aria-label", `Karte der Adressen in ${stadt.name}. Alle Adressen stehen auch in der Liste.`);
  $("svg").replaceWith(svg);
  karte = baueKarte(svg, kacheln, mitPunkt, haus => { zeigeStrasse(verzeichnis.strassen.find(s => s.id === haus.strasse), haus.personen[0]); });
  $("ganz").textContent = `Ganz ${stadt.name}`;
}

const gewaehlteStadt = () => STAEDTE.find(s => s.id === new URLSearchParams(location.search).get("stadt")) ?? STAEDTE[0];
const LADEFEHLER = "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.";

try {
  bediene();
  [quellen, werte] = await Promise.all(["daten/quellen.json", "daten/werte.json"].map(lade));
  auswertungen = new Map(await Promise.all(STAEDTE.map(async s => [s.id, await lade(`daten/${s.auswertung}.json`)])));
  const anzahl = s => auswertungen.get(s.id).bestaetigt;
  $("anzahl").textContent = zahl(STAEDTE.reduce((n, s) => n + anzahl(s), 0));
  $("staedte").append(...STAEDTE.map(s => {
    const k = el("button", { type: "button", textContent: s.name });
    k.dataset.stadt = s.id;
    k.onclick = async () => {
      await startklar;
      try { await wechsle(s); } catch (fehler) { console.error(fehler); return melde("Nicht geladen", LADEFEHLER); }
      history.replaceState(null, "", location.pathname + (s === STAEDTE[0] ? "" : `?stadt=${s.id}`));
      zeigeStart();
    };
    return k;
  }));
  zeigeZahlen(werte);
  await wechsle(gewaehlteStadt());
  $("gross").onclick = () => karte.zoome(0.5);
  $("klein").onclick = () => karte.zoome(2);
  $("ganz").onclick = () => karte.ganz();
  window.addEventListener("hashchange", ausAdresse);
  if (!ausAdresse()) zeigeStart();
  document.documentElement.dataset.bereit = "1";
  fertig();
} catch (fehler) {
  console.error(fehler);
  $("ergebnis").replaceChildren(el("p", { textContent: LADEFEHLER }));
}

function stadtteilliste(ebene) {
  const teile = [...verzeichnis.stadtteile].sort((a, b) => b.anzahl - a.anzahl);
  return [
    el(ebene, { textContent: `${stadt.name} nach ${stadt.teil}`, tabIndex: -1 }),
    el("ul", { className: "karte strassen" }, ...teile.slice(0, 5).map(t => el("li", {}, knopf(t.name, () => { zeigeStadtteil(t); springe(); }), el("span", { textContent: zahl(t.anzahl) })))),
    teile.length > 5 ? el("p", { className: "hinweis", textContent: `Dazu ${teile.length - 5} weitere ${stadt.teile}, zu finden über die Suche.` }) : "",
  ];
}

// Drei Menschen, deren Schicksal sich an diesem Kalendertag entschied, dazu die Zahl der übrigen.
function zeigeHeute() {
  const jetzt = new Date(), fund = anDiesemTag(verzeichnis.personen, jetzt.getDate(), jetzt.getMonth() + 1);
  if (!fund) return "";
  const { jahr, eintraege: e } = fund, vor = jetzt.getFullYear() - jahr, rest = e.length - 3;
  const zeilen = e.slice(0, 3).map(({ p, zeile }) => el("li", {},
    knopf(p.n, () => { waehle({ art: "person", e: p }); }),
    el("p", { textContent: `${zeile} · ${p.a}` })));
  return el("section", { className: "karte heute", ariaLabel: "An diesem Tag" },
    el("h2", { textContent: `Heute vor ${vor} Jahren` }),
    el("p", { className: "hinweis", textContent: `${jetzt.toLocaleDateString("de-DE", { day: "numeric", month: "long" })} ${jahr} in den Inschriften und Listen aus ${stadt.name}` }),
    el("ul", {}, ...zeilen),
    rest > 0 ? el("p", { className: "hinweis", textContent: `Und ${rest === 1 ? "ein weiterer Mensch" : `${zahl(rest)} weitere Menschen`} an diesem Tag.` }) : null);
}

function zeigeStart() {
  $("spalten").classList.add("start");
  $("ergebnis").replaceChildren(zeigeHeute(), ...stadtteilliste("h2"));
}

// Der Verweis auf die Aktensuche öffnet den eingeklappten Abschnitt.
document.addEventListener("click", e => { if (e.target.closest?.('a[href="#akte"]')) $("akte").open = true; });

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) {
  new ResizeObserver(() => parent.postMessage({ typ: "opfer-kartei:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);
}
