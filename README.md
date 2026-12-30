# Die andere Seite der Kartei

Die Seite beantwortet: Wer wurde in meiner Straße von den Nationalsozialisten verfolgt? Ausgaben: Frankfurt, Berlin, Hamburg, Köln und Bremen. Statische Seite in `docs/`, alle Eingaben bleiben im Browser.

Online: https://fabian2964.github.io/die-andere-seite-der-kartei/

## Daten

| Quelle | Art | Rolle | Lizenz |
|---|---|---|---|
| [Wikipedia, 36 Listen der Stolpersteine nach Stadtteil](https://de.wikipedia.org/wiki/Liste_der_Stolpersteine_in_Frankfurt_am_Main) | Wikitext-Tabellen über die Schnittstelle, laufend gepflegt | angezeigte Daten | CC BY-SA 4.0 |
| [Initiative Stolpersteine Frankfurt, Gesamtliste](https://www.stolpersteine-frankfurt.de/de/dokumentation) | PDF, neue Fassung nach jeder Verlegung | Abgleich jeder Person | keine Angabe |
| [Wikidata](https://www.wikidata.org/), Stolpersteine in Berlin, Hamburg und Bremen | SPARQL-Abfrage | angezeigte Daten: Name, Adresse, Lage, Wortlaut der Inschrift | CC0 |
| [Stolpersteine Berlin](https://www.stolpersteine-berlin.de/de/stolpersteine-finden), [Stolpersteine Hamburg](https://stolpersteine-hamburg.de/suchergebnisse), [Stolpersteine Bremen](https://stolpersteine-bremen.de/suche.php) | Verzeichnisse als HTML-Seiten | Abgleich nach Name, Adresse, Geburtsjahr, dazu Ortsteil und Link | keine Angabe |
| [Wikipedia, 45 Listen für Köln](https://de.wikipedia.org/wiki/Liste_der_Stolpersteine_in_K%C3%B6ln) | Wikitext-Tabellen | angezeigte Daten | CC BY-SA 4.0 |
| Stadt Köln, NS-Dokumentationszentrum, über das Geoportal der Stadt | JSON | Abgleich nach Name und Adresse | dl-de/zero-2-0 |
| [TopPlusOpen](https://gdz.bkg.bund.de/), © BKG | Kartenkacheln, lokal in `docs/karte/` | Hintergrund | dl-de/by-2-0 |

Weitere Quellen, Stand und zulässiges Alter stehen in `docs/daten/quellen.json`, einzelne Zahlen in `docs/daten/werte.json`.

**Lizenz der Daten:** `personen.json`, `auswertung.json` und `koeln*.json` in `docs/daten/` sind aus der Wikipedia abgeleitet und stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.de), Autoren siehe Versionsgeschichten der Listen. Die verwendeten Versionen nennt `auswertung.json`. Gekürzt, vereinheitlicht und mit Hinweisen aus dem Abgleich ergänzt.

**Offener Punkt:** Die Initiative Frankfurt, Stolpersteine Berlin, Stolpersteine Hamburg und Stolpersteine Bremen nennen für ihre Listen keine Lizenz. Die Listen werden deshalb nicht veröffentlicht, sie dienen dem Vergleich. Die Seite nennt daraus einzelne abweichende Angaben, für Berlin den Ortsteil und für Hamburg den Bezirk, und verlinkt die Person. Vor einem redaktionellen Einsatz sollten die vier Stellen gefragt werden.

### So läuft der Abgleich

1. `werkzeug/wiki.mjs` liest die Tabellen, `werkzeug/liste.py` das PDF.
2. `werkzeug/abgleich.mjs` ordnet Person zu Person nach Name, Adresse und Geburtsdatum. Zugeordnet wird bei übereinstimmendem vollem Namen plus Straße oder Geburtstag, oder bei gleicher Straße und gleichem Geburtstag.
3. `werkzeug/aufbereiten.mjs` übernimmt nur Menschen, die in beiden Quellen stehen, und schreibt abweichende Angaben dazu.
4. Fehlen auf einmal viele Menschen oder ändert sich der Aufbau einer Quelle, bricht das Laden ab und die alte Fassung bleibt.

Für Berlin, Hamburg, Köln und Bremen übernimmt das `werkzeug/staedte.mjs`: `listen.mjs` liest die Verzeichnisse, `inschrift.mjs` gliedert den Wortlaut der Steine. Die zweite Quelle nennt dort nur Name, Adresse und (außer in Köln) das Geburtsjahr. Das Schicksal ist deshalb nur in einer Stichprobe geprüft, siehe `recherche/datenpruefung.md`.

Was sich von Stadt zu Stadt unterscheidet, steht in `docs/staedte.js`. Eine neue Stadt braucht dort einen Eintrag, einen Lader in `werkzeug/staedte.mjs`, zwei Quellen in `quellen.json` und Kartenkacheln.

Der vollständige Abgleich liegt nach `npm run daten` in `.cache/abgleich.json`.

### Bekannte Lücken

- Nur Menschen mit Stolperstein, also ein Teil der Verfolgten.
- Für rund ein Drittel der Adressen fehlen Koordinaten. Sie stehen in der Liste, aber nicht auf der Karte.
- Beide Quellen stützen sich teils auf dieselben Biografien der Stadt Frankfurt. Ein Fehler dort kann in beiden stehen.
- In Köln liegen Steine für Sinti und Roma, die statt eines Namens nur eine Nummer tragen. Sie lassen sich keiner Person zuordnen und fehlen.
- Berliner Inschriften liegen in Großbuchstaben vor. Die Schreibweise wird angepasst, der Wortlaut nicht.
- Offensichtliche Schreibfehler in Ortsnamen sind korrigiert, siehe `glaette` in `werkzeug/aufbereiten.mjs`. Sonst bleibt der Wortlaut.

### Alter und Kalendertag

`docs/leben.js` rechnet das Alter aus Geburt und erster datierter Deportation. Fehlt ein Jahr oder widersprechen sich die Quellen beim Geburtstag, bleibt es weg. „Heute vor … Jahren“ nutzt nur Tage, die direkt bei einem Ereignis stehen, nie Geburtstage.

### Schutz von Personen

Wer jünger als 111 Jahre sein könnte und dessen Tod in der NS-Zeit nicht verzeichnet ist, erscheint nur mit Geburtsjahr.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm start` | Vorschau unter http://localhost:8123 |
| `npm run daten` | neue Daten laden und abgleichen, braucht `pip install pdfplumber` |
| `node werkzeug/staedte.mjs berlin` | eine der anderen Städte laden, ohne Angabe alle vier. Dauert beim ersten Mal rund 30 Minuten, weil die Seiten schonend abgerufen werden |
| `node werkzeug/karte.mjs berlin` | fehlende Kartenkacheln laden |
| `npm test` | Abgleich, Suche und Stimmigkeit der Daten testen |
| `npm run pruefen` | Belege, Alter und Prüftermine prüfen |
| `npm run pruefen:veroeffentlichen` | zusätzlich Lizenzen und Freigabe |
| `npm run test:e2e` | Bedienung und Barrierefreiheit, legt Bilder in `bilder/` ab |

GitHub Actions lädt die Daten für Frankfurt täglich und die der anderen Städte monatlich, prüft sie und veröffentlicht die Seite nur, wenn alles bestanden ist.

## Grenzen

Die Seite entscheidet nicht, welche von zwei widersprüchlichen Angaben stimmt. Ob es zu einer Person eine Entschädigungsakte gibt, weiß sie nicht; sie führt nur zur Suche im Archiv.

## Später

- weitere Städte mit zwei prüfbaren Quellen
- Verknüpfung mit dem Themenportal Wiedergutmachung über die Schnittstelle der Deutschen Digitalen Bibliothek (Schlüssel nötig)
- redaktionelle Geschichten zu einzelnen Akten
