// Legt die Kartenkacheln (TopPlusOpen, © BKG, dl-de/by-2-0) unter docs/karte/ ab, damit die Seite nichts von außen lädt.
// Von Hand aufrufen, wenn neue Gegenden dazukommen: node werkzeug/karte.mjs berlin
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { kachel } from "../docs/geo.js";
import { hole } from "./holen.mjs";

const ziel = fileURLToPath(new URL("../docs/karte/", import.meta.url));
const stadt = process.argv[2] ?? "frankfurt";
const personen = JSON.parse(readFileSync(new URL(`../docs/daten/${stadt === "frankfurt" ? "personen" : stadt}.json`, import.meta.url), "utf8"));
const punkte = personen.filter(p => p.p).map(p => p.p);
const liste = new Set();
for (const [z, rand] of [[12, 1.6], [15, stadt === "frankfurt" ? 0.55 : 0.3]]) for (const p of punkte) {
  const [x, y] = kachel(p, z);
  for (let i = Math.floor(x - rand); i <= Math.floor(x + rand); i++)
    for (let j = Math.floor(y - rand); j <= Math.floor(y + rand); j++) liste.add(`${z}/${i}/${j}`);
}
const fehlt = [...liste].filter(k => !existsSync(`${ziel}${k.replaceAll("/", "-")}.png`));
mkdirSync(ziel, { recursive: true });
console.log(`${liste.size} Kacheln, ${fehlt.length} neu`);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let k; (k = fehlt.pop());) {
    const [z, x, y] = k.split("/");
    const antwort = await hole(`https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web_light_grau/default/WEBMERCATOR/${z}/${y}/${x}.png`);
    writeFileSync(`${ziel}${z}-${x}-${y}.png`, Buffer.from(await antwort.arrayBuffer()));
  }
}));
writeFileSync(`${ziel}kacheln-${stadt}.json`, JSON.stringify([...liste].sort()) + "\n");
