// Was sich von Stadt zu Stadt unterscheidet: Dateien, Quellen, Archive. Alles andere steht in app.js.
const BEIDE = { alle: "Für alle nennen beide Quellen den Tod in der NS-Zeit oder an ihren Folgen.", rest: "nennen beide Quellen den Tod in der NS-Zeit oder an ihren Folgen." };
const STEIN = { alle: "Alle Inschriften nennen den Tod.", rest: "nennt die Inschrift den Tod." };
const NICHTS_GEFUNDEN = ["Nichts gefunden?", "Der Antrag kann auch in einem anderen Bundesland gestellt worden sein. Die ", ["Bundeszentralkartei in Düsseldorf", "https://www.brd.nrw.de/document/20230201_1_15_BZK_Merkblatt_deutsch.pdf"], " weiß, wo eine Akte liegt. Auskunft gibt sie Betroffenen und öffentlichen Stellen wie Archiven. Bundesweit hilft das ", ["Themenportal Wiedergutmachung", "https://www.archivportal-d.de/themenportale/wiedergutmachung"], "."];
const NOTIEREN = jahrgang => ["Name und Geburtsdatum notieren.", jahrgang ? "Auf den Steinen steht meist nur der Jahrgang. Archive fragen oft nach dem genauen Datum." : "Bei Menschen, die noch leben könnten, zeigt diese Seite nur das Geburtsjahr."];

export const STAEDTE = [
  {
    id: "frankfurt", name: "Frankfurt", datei: "personen", auswertung: "auswertung", mitte: [50.11, 8.68],
    teil: "Stadtteil", teile: "Stadtteile", tod: BEIDE,
    linkBasis: "https://frankfurt.de/frankfurt-entdecken-und-erleben/stadtportrait/stadtgeschichte/stolpersteine/", linkText: "Biografie bei der Stadt Frankfurt",
    quellen: ["wikipedia", "initiative"],
    archiv: [
      NOTIEREN(false),
      ["In Wiesbaden suchen.", "Das Hessische Hauptstaatsarchiv verwahrt knapp {akten} Entschädigungsakten aus ganz Hessen. ", ["Abteilung 518 im Archivsystem Arcinsys", "https://arcinsys.hessen.de/arcinsys/list.action?nodeid=g81576&page=1&sorting=41&reload=true"]],
      NICHTS_GEFUNDEN,
      ["Akte einsehen.", "Personenbezogene Akten sind in Hessen bis zehn Jahre nach dem Tod geschützt. Eine Verkürzung ", ["lässt sich beantragen", "https://landesarchiv.hessen.de/nutzen-forschen/schutzfristen"], "."],
    ],
  },
  {
    id: "berlin", name: "Berlin", datei: "berlin", auswertung: "berlin-auswertung", mitte: [52.51, 13.39],
    teil: "Ortsteil", teile: "Ortsteile", tod: STEIN,
    linkBasis: "https://www.stolpersteine-berlin.de/de/", linkText: "Mehr bei Stolpersteine Berlin",
    quellen: ["wikidata-berlin", "berlin"], gleichnamige: true,
    archiv: [
      NOTIEREN(true),
      ["Beim Landesarchiv Berlin anfragen.", "Es übernahm 2026 bis zu {aktenBerlin} Akten der Berliner Entschädigungsbehörde. ", ["Mitteilung des Senats", "https://www.berlin.de/sen/kultgz/aktuelles/pressemitteilungen/2026/pressemitteilung.1643460.php"]],
      NICHTS_GEFUNDEN,
    ],
  },
  {
    id: "hamburg", name: "Hamburg", datei: "hamburg", auswertung: "hamburg-auswertung", mitte: [53.56, 10.0],
    teil: "Bezirk", teile: "Bezirke", tod: STEIN,
    linkBasis: "https://stolpersteine-hamburg.de/item/", linkText: "Biografie bei Stolpersteine Hamburg",
    quellen: ["wikidata-hamburg", "hamburg"],
    archiv: [
      NOTIEREN(true),
      ["Im Staatsarchiv Hamburg suchen.", "Der Bestand 351-11, Amt für Wiedergutmachung, umfasst rund {aktenHamburg} Einzelfallakten. Manche liegen unter dem Namen von Angehörigen. ", ["Bestand im Archivportal", "https://www.archivportal-d.de/item/UOWYB6MO5L54FOZ7LQDZB7APRYBOKT5V?holdinglist_id=6205"]],
      NICHTS_GEFUNDEN,
    ],
  },
  {
    id: "koeln", name: "Köln", datei: "koeln", auswertung: "koeln-auswertung", mitte: [50.94, 6.96],
    teil: "Stadtteil", teile: "Stadtteile", tod: STEIN,
    quellen: ["wikipedia-koeln", "koeln"],
    archiv: [
      NOTIEREN(true),
      ["Beim Landesarchiv in Duisburg anfragen.", "Die Abteilung Rheinland verwahrt Entschädigungsakten der Bezirksregierungen. Viele sind noch nicht erschlossen und nur mit Genehmigung einzusehen. ", ["Übersicht der Bestände", "https://www.archivportal-d.de/themenportale/wiedergutmachung/archive/nordrhein-westfalen"]],
      NICHTS_GEFUNDEN,
      ["Akte einsehen.", "Personenbezogene Akten sind in Nordrhein-Westfalen bis zehn Jahre nach dem Tod geschützt, bei unbekanntem Todesjahr bis hundert Jahre nach der Geburt."],
    ],
  },
  {
    id: "bremen", name: "Bremen", datei: "bremen", auswertung: "bremen-auswertung", mitte: [53.08, 8.8],
    teil: "Stadtteil", teile: "Stadtteile", tod: STEIN,
    linkBasis: "https://stolpersteine-bremen.de/detail.php?id=", linkText: "Mehr bei Stolpersteine Bremen",
    quellen: ["wikidata-bremen", "bremen"],
    archiv: [
      NOTIEREN(true),
      ["Im Staatsarchiv Bremen suchen.", "Die Entschädigungsakten des Landesamts für Wiedergutmachung liegen im Bestand 4,54. Für die gezielte Suche rät das Archiv zu einer schriftlichen Anfrage oder zur Beratung vor Ort. ", ["Leitfaden des Archivs", "https://www.staatsarchiv.bremen.de/sixcms/media.php/13/Leitfaden%20Entsch%C3%A4digung%202024-04-25.pdf"]],
      NICHTS_GEFUNDEN,
    ],
  },
];
