// Liest die Seiten und Dateien der Städte. Ohne Netz, damit testbar.
import { liesInschrift } from "./inschrift.mjs";
import { reinige, zellen } from "./wiki.mjs";

const entziffere = t => t.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// „Elise Beermann (geb. Philipp)“ wird zu „Beermann, Elise“ für den Abgleich. Die Anzeige behält die Fassung der Quelle.
export function nachVorname(anzeige) {
  const teile = anzeige.replace(/\(.*?\)/g, " ").replace(/\bgeb\. .*/, "").trim().split(/\s+/);
  return `${teile.at(-1)}, ${teile.slice(0, -1).join(" ")}`;
}
const person = (anzeige, adresse, stadtteil, jahr, link) => ({ anzeige, name: nachVorname(anzeige), adresse, stadtteil, geboren: /^\d{4}$/.test(jahr) ? jahr : "", tod: "", schicksal: "", verlegt: "", link });

export function liesBerlin(html) {
  const personen = [...html.matchAll(/views-field-last-name"><a href="([^"]+)">([\s\S]*?)<\/a>[\s\S]*?birthday__year">([\s\S]*?)<\/td>[\s\S]*?field-district">([\s\S]*?)<\/td>[\s\S]*?views-field-street">([\s\S]*?)<\/td>/g)]
    .map(([, link, name, jahr, teil, strasse]) => person(entziffere(name).replace(/\s+\)/g, ")"), entziffere(strasse), entziffere(teil), entziffere(jahr), `https://www.stolpersteine-berlin.de${link}`));
  return { personen, letzte: Math.max(...[...html.matchAll(/[?&;]page=(\d+)/g)].map(m => Number(m[1]))) };
}

export function liesHamburg(html) {
  const personen = [...html.matchAll(/<p class="name">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/p>([\s\S]*?)<\/li>/g)].map(([, link, name, rest]) => {
    const [teil = "", strasse = ""] = (/<p class="address">([\s\S]*?)<\/p>/.exec(rest)?.[1] ?? "").split(/<br\s*\/?>/).map(entziffere);
    return person(entziffere(name), strasse, teil, /geb\. (\d{4})/.exec(rest)?.[1] ?? "", link);
  });
  return { personen, letzte: Math.max(...[...html.matchAll(/\/p:(\d+)/g)].map(m => Number(m[1]))) };
}

// Dieselbe Adresse, andere Schreibweise als in Wikidata.
const wieWikidata = a => a.replace(/str\.(?=\d)/g, "str. ").replace(/(^|[\s/])Gr\. /g, "$1Große ").replace(/^St\.-(?=.*-Str)/, "Sankt-").replace(/^Aschenburg\/Ecke Faulenstraße$/, "Faulenstraße/Aschenburg").replace(/^Stiftungsweg 2 \((Egestorff-Stiftung)\)$/, "$1");
// Nennt keinen Stadtteil, der kommt aus Wikidata.
export function liesBremen(html) {
  const personen = [...html.matchAll(/<tr>((?:<td class='row_\d'><a href='detail\.php\?id=\d+'>[^<]*<\/a><\/td>){3}.*?)<\/tr>/gs)].map(([, zeile]) => {
    const [nachname, vorname, strasse, jahr = ""] = [...zeile.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(m => entziffere(m[1]));
    return { ...person(`${vorname} ${nachname}`, wieWikidata(strasse), "", /\d{4}/.exec(jahr)?.[0] ?? "", `https://stolpersteine-bremen.de/detail.php?id=${/id=(\d+)/.exec(zeile)[1]}`), name: `${nachname}, ${vorname}` };
  });
  return { personen, letzte: Math.max(...[...html.matchAll(/[?&;]site=(\d+)/g)].map(m => Number(m[1]))) };
}

export function liesKoelnListe({ features }) {
  return features.filter(f => f.attributes.name).map(({ attributes: a }) => ({ name: a.name, anzeige: a.name, adresse: a.adresse_original ?? "", stadtteil: a.stadtteil, geboren: "", tod: "", schicksal: "", verlegt: "", link: a.url }));
}

export function liesKoeln(wikitext, stadtteil) {
  const eintraege = [];
  for (const [tabelle] of wikitext.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
    if (!/Details zur Inschrift/.test(tabelle)) continue;
    for (const zeile of tabelle.replace(/\n\|\}$/, "").split(/\n\|-[^\n]*/).slice(1)) {
      const [, wer, wo] = zellen(`\n${zeile.replace(/^\n+|\n+$/g, "")}`);
      if (!wer || !wo) continue;
      const name = reinige(/'''([\s\S]*?)'''/.exec(wer.inhalt)?.[1] ?? "").join(" ");
      if (!name) continue;
      const alles = reinige(wer.inhalt.replace(/^\s*[:*]+/gm, "")), jahr = /Jahrgang\D{0,12}(\d{4})/i.exec(alles.join(" "))?.[1] ?? null;
      const maedchen = /(?:^|\s)(geb\. \p{Lu}[^()\n]*?)\s*(?:\(|$)/mu.exec(alles.join("\n"))?.[1];
      const punkt = /NS=([\d.]+)\|EW=([\d.]+)/.exec(wo.inhalt);
      // Nach der Zeile mit dem Jahrgang folgt der Wortlaut des Steins, je Zeile eine Angabe.
      const i = Math.max(alles.findIndex(z => /Jahrgang/i.test(z)), alles.findIndex(z => z.includes(name)));
      const text = alles.slice(i + 1).filter(z => !/^[?.\s]*$/.test(z));
      const wortlaut = liesInschrift(`JG. 1900 ${text.join(" ")}`);
      eintraege.push({
        stadtteil, name, adresse: reinige(wo.inhalt)[0]?.replace(/\s*\(\s*\)?\s*$/, "") ?? "", punkt: punkt && [Number(punkt[1]), Number(punkt[2])],
        zeilen: jahr ? [`geb. ${jahr}`] : [], verlegt: null, tod: wortlaut.tod,
        text: [...(maedchen ? [maedchen.trim()] : []), ...(jahr ? [`Jg. ${jahr}`] : []), ...wortlaut.zeilen.slice(1)],
      });
    }
  }
  return eintraege;
}
