"""Liest die Gesamtliste der Initiative Stolpersteine Frankfurt (PDF) als JSON.

Dient nur dem Abgleich. Die Ausgabe bleibt in .cache/ und wird nicht veröffentlicht.
Aufruf: python3 -I werkzeug/liste.py <liste.pdf> <ziel.json>
"""
import json
import sys

import pdfplumber

SPALTEN = ["Adresse", "Stadtteil", "Name, Vorname", "Geburtsname", "Geburts-\ndatum",
           "Verfolgungsschicksal\n(Flucht, Haft, Deportation etc.)", "Todes-\ndatum", "Verlege-\ndatum"]

zeilen = []
with pdfplumber.open(sys.argv[1]) as pdf:
    for seite in pdf.pages:
        for tabelle in seite.extract_tables():
            zeilen += tabelle
if not zeilen or zeilen[0] != SPALTEN:
    sys.exit(f"Aufbau der Liste hat sich geändert: {zeilen[:1]}")

personen = []
for z in zeilen:
    adresse, stadtteil, name, geborene, geboren, schicksal, tod, verlegt = [(f or "").strip() for f in z]
    if not adresse or adresse == "Adresse" or geborene in ("Stolperschwelle", "Kopfstein"):
        continue
    personen.append({"adresse": adresse, "stadtteil": stadtteil, "name": name, "geboren": geboren,
                     "schicksal": schicksal, "tod": tod, "verlegt": verlegt})
with open(sys.argv[2], "w", encoding="utf-8") as ziel:
    json.dump(personen, ziel, ensure_ascii=False)
print(len(personen), "Personen in der Liste der Initiative")
