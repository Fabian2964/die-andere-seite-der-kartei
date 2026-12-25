// Liest die Tabellen der Wikipedia-Listen „Stolpersteine in Frankfurt-…“ (Wikitext).
const MONATE = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
// Vor dem Jahr fehlt in den Quellen manchmal der Punkt: „19.4 1928“.
const DATUM = /(\d{1,2})\s*\.\s*(?:(\d{1,2})\s*(?:[.,]|\s)|([A-Za-zä]{3})[a-zä]*\s*\.?)\s*(\d{4})/g;

// Alle vollständigen Daten eines Textes als "JJJJ-MM-TT".
export function daten(text = "") {
  const vorlage = [...text.matchAll(/\{\{DatumZelle\|(\d{4}-\d\d-\d\d)/g)].map(t => t[1]);
  const sonst = [...text.matchAll(DATUM)].flatMap(([, tag, monat, wort, jahr]) => {
    const m = monat ? Number(monat) : MONATE.indexOf(wort.toLowerCase().replace("mar", "mär")) + 1;
    return m >= 1 && m <= 12 && tag >= 1 && tag <= 31 ? [`${jahr}-${String(m).padStart(2, "0")}-${tag.padStart(2, "0")}`] : [];
  });
  return [...vorlage, ...sonst];
}

// Geburtsangabe als "JJJJ-MM-TT", "JJJJ" oder null.
export function geburt(zeilen) {
  for (const z of zeilen) {
    const m = /^(?:.*?\b(?:geb(?:oren)?|jg|jahrgang)\b\.?:?|\*)?\s*(?:am\s+)?((?:\d{1,2}\s*\.\s*(?:\d{1,2}\s*(?:[.,]|\s)|[A-Za-zä]+\s*\.?)\s*)?\d{4})(?!\d)/i.exec(z);
    if (!m) continue;
    // Eine Zeile ohne „geb.“ zählt nur, wenn sie aus nichts als dem Datum besteht.
    if (!/\b(geb|geboren|jg|jahrgang)\b|\*/i.test(z) && z.trim() !== m[1]) continue;
    return daten(m[1])[0] ?? m[1].slice(-4);
  }
  return null;
}

const ENTITAETEN = { nbsp: " ", amp: "&", quot: '"', lt: "<", gt: ">", ndash: "–", shy: "" };
export function reinige(text) {
  return text
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->|-+>/g, "")
    .replace(/\[\[(?:Datei|File|Bild):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s*([^\]]*)\]/g, "$1")
    .replace(/<\/?br\s*\/?>/gi, "\n")
    .replace(/\{\{[^{}]*\}\}|<[^>]+>|'{2,}/g, "")
    .replace(/&(\w+);/g, (alles, name) => ENTITAETEN[name] ?? alles)
    .split("\n").map(z => z.replace(/\s+/g, " ").trim()).filter(Boolean);
}

// Zerlegt eine Tabellenzeile in Zellen { attribute, inhalt }.
export function zellen(block) {
  const teile = [];
  let tiefe = 0, aktuell = null;
  for (let i = 0; i < block.length; i++) {
    const zwei = block.slice(i, i + 2);
    if (zwei === "[[" || zwei === "{{" || zwei === "]]" || zwei === "}}") {
      tiefe += zwei === "[[" || zwei === "{{" ? 1 : -1;
      if (aktuell !== null) aktuell += zwei;
      i++;
      continue;
    }
    const neueZeile = tiefe <= 0 && block[i] === "\n" && /^\s*\|(?![-}])/.exec(block.slice(i + 1, i + 40));
    if (neueZeile || (tiefe <= 0 && zwei === "||")) {
      if (aktuell !== null) teile.push(aktuell);
      aktuell = "";
      i += neueZeile ? neueZeile[0].length : 1;
      continue;
    }
    if (aktuell !== null) aktuell += block[i];
  }
  if (aktuell !== null) teile.push(aktuell);
  return teile.map(t => {
    const m = /^\s*((?:(?:data-sort-value|style|rowspan|class|colspan|valign|align)\s*=\s*(?:"[^"]*"?|[^|\n]*?)\s*)+)\|(?!\|)/.exec(t);
    return m ? { attribute: m[1], inhalt: t.slice(m[0].length) } : { attribute: "", inhalt: t };
  });
}

export function liesListe(wikitext, stadtteil) {
  const eintraege = [];
  for (const [tabelle] of wikitext.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
    if (!/!\s*Verfolgungsschicksal/.test(tabelle)) continue;
    let rest = 0, ort = null;
    for (const zeile of tabelle.replace(/\n\|\}$/, "").split(/\n\|-[^\n]*/).slice(1)) {
      let z = zellen(`\n${zeile.replace(/^\n+|\n+$/g, "")}`);
      if (!z.some(c => c.inhalt.trim())) continue;
      if (rest <= 0) {
        rest = Number(/rowspan\s*=\s*"?\s*(\d+)/.exec(z[0].attribute)?.[1] ?? 1);
        const punkt = /NS=([\d.]+)\|EW=([\d.]+)/.exec(z[0].inhalt);
        ort = { adresse: reinige(z[0].inhalt)[0] ?? "", punkt: punkt && [Number(punkt[1]), Number(punkt[2])] };
        z = z.slice(1);
      }
      rest--;
      const [name, schicksal, verlegt] = z;
      eintraege.push({
        stadtteil, ...ort,
        name: reinige(name?.inhalt ?? "").join(" "),
        link: /https:\/\/frankfurt\.de\/[^\s\]]+/.exec(name?.inhalt ?? "")?.[0] ?? null,
        zeilen: reinige(schicksal?.inhalt ?? ""),
        verlegt: daten(verlegt?.inhalt)[0] ?? null,
      });
    }
  }
  return eintraege;
}
