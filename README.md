# Die andere Seite der Kartei

Die Seite beantwortet: Wer wurde in meiner Straße von den Nationalsozialisten verfolgt? Erste Ausgabe: Frankfurt am Main. Statische Seite in `docs/`, alle Eingaben bleiben im Browser.

Online: https://fabian2964.github.io/die-andere-seite-der-kartei/

## Daten

| Quelle | Art | Rolle | Lizenz |
|---|---|---|---|
| [Wikipedia, 36 Listen der Stolpersteine nach Stadtteil](https://de.wikipedia.org/wiki/Liste_der_Stolpersteine_in_Frankfurt_am_Main) | Wikitext-Tabellen über die Schnittstelle, laufend gepflegt | angezeigte Daten | CC BY-SA 4.0 |
| [Initiative Stolpersteine Frankfurt, Gesamtliste](https://www.stolpersteine-frankfurt.de/de/dokumentation) | PDF, neue Fassung nach jeder Verlegung | Abgleich jeder Person | keine Angabe |
| [TopPlusOpen](https://gdz.bkg.bund.de/), © BKG | Kartenkacheln, lokal in `docs/karte/` | Hintergrund | dl-de/by-2-0 |

Weitere Quellen, Stand und zulässiges Alter stehen in `docs/daten/quellen.json`, einzelne Zahlen in `docs/daten/werte.json`.

**Lizenz der Daten:** `docs/daten/personen.json` und `docs/daten/auswertung.json` sind aus der Wikipedia abgeleitet und stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de), Autoren siehe Versionsgeschichten der Listen. Die verwendeten Versionen nennt `auswertung.json`. Gekürzt, vereinheitlicht und mit Hinweisen aus dem Abgleich ergänzt.

**Offener Punkt:** Die Initiative nennt für ihre Liste keine Lizenz. Die Liste wird deshalb nicht veröffentlicht, sie dient nur dem Vergleich. Wo sie abweicht, nennt die Seite die einzelne abweichende Angabe. Vor einem redaktionellen Einsatz sollte die Initiative gefragt werden.

### So läuft der Abgleich

1. `werkzeug/wiki.mjs` liest die Tabellen, `werkzeug/liste.py` das PDF.
2. `werkzeug/abgleich.mjs` ordnet Person zu Person nach Name, Adresse und Geburtsdatum. Zugeordnet wird bei übereinstimmendem vollem Namen plus Straße oder Geburtstag, oder bei gleicher Straße und gleichem Geburtstag.
3. `werkzeug/aufbereiten.mjs` übernimmt nur Menschen, die in beiden Quellen stehen, und schreibt abweichende Angaben dazu.
4. Fehlen auf einmal viele Menschen oder ändert sich der Aufbau einer Quelle, bricht das Laden ab und die alte Fassung bleibt.

Der vollständige Abgleich liegt nach `npm run daten` in `.cache/abgleich.json`.

### Bekannte Lücken

- Nur Menschen mit Stolperstein, also ein Teil der Verfolgten.
- Für rund ein Drittel der Adressen fehlen Koordinaten. Sie stehen in der Liste, aber nicht auf der Karte.
- Beide Quellen stützen sich teils auf dieselben Biografien der Stadt Frankfurt. Ein Fehler dort kann in beiden stehen.
- Offensichtliche Schreibfehler in Ortsnamen sind korrigiert, siehe `glaette` in `werkzeug/aufbereiten.mjs`. Sonst bleibt der Wortlaut.

### Schutz von Personen

Wer jünger als 111 Jahre sein könnte und dessen Tod in der NS-Zeit nicht verzeichnet ist, erscheint nur mit Geburtsjahr.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm start` | Vorschau unter http://localhost:8123 |
| `npm run daten` | neue Daten laden und abgleichen, braucht `pip install pdfplumber` |
| `node werkzeug/karte.mjs` | fehlende Kartenkacheln laden |
| `npm test` | Abgleich, Suche und Stimmigkeit der Daten testen |
| `npm run pruefen` | Belege, Alter und Prüftermine prüfen |
| `npm run pruefen:veroeffentlichen` | zusätzlich Lizenzen und Freigabe |
| `npm run test:e2e` | Bedienung und Barrierefreiheit, legt Bilder in `bilder/` ab |

GitHub Actions lädt die Daten täglich, prüft sie und veröffentlicht die Seite nur, wenn alles bestanden ist.

## Grenzen

Die Seite entscheidet nicht, welche von zwei widersprüchlichen Angaben stimmt. Ob es zu einer Person eine Entschädigungsakte gibt, weiß sie nicht; sie führt nur zur Suche im Archiv.

## Später

- weitere Städte mit zwei prüfbaren Quellen
- Verknüpfung mit dem Themenportal Wiedergutmachung über die Schnittstelle der Deutschen Digitalen Bibliothek (Schlüssel nötig)
- redaktionelle Geschichten zu einzelnen Akten
