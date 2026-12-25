// Karte aus lokal abgelegten Kacheln (TopPlusOpen, © BKG). Einheit im SVG: Bildpunkte der Zoomstufe 15.
import { kachel } from "./geo.js";

const NS = "http://www.w3.org/2000/svg";
const form = (name, attribute) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attribute)) e.setAttribute(k, v);
  return e;
};

export function baueKarte(svg, kacheln, haeuser, beiWahl) {
  const ort = new Map(haeuser.map(h => [h.id, kachel(h.punkt, 15).map(x => x * 256)]));
  const grob = form("g", { class: "grund" }), fein = form("g", { class: "grund" }), punkte = form("g", {});
  svg.append(grob, fein, punkte);
  const liste = kacheln.map(k => { const [z, x, y] = k.split("/").map(Number); const g = 256 * 2 ** (15 - z); return { z, x: x * g, y: y * g, g, bild: `karte/${z}-${x}-${y}.png` }; });
  const kreise = new Map(haeuser.map(h => [h.id, form("circle", { cx: ort.get(h.id)[0], cy: ort.get(h.id)[1] })]));
  punkte.append(...kreise.values());
  let sicht, gewaehlt = new Set();
  const geladen = new Set();

  function male() {
    const { width, height } = svg.getBoundingClientRect();
    if (!width || !sicht) return;
    const b = sicht.b, h = b * height / width, x0 = sicht.x - b / 2, y0 = sicht.y - h / 2, px = b / width;
    svg.setAttribute("viewBox", `${x0} ${y0} ${b} ${h}`);
    // Grobe Kacheln immer, feine erst, wenn sie nicht stark verkleinert würden.
    const nah = px < 3;
    fein.style.display = nah ? "" : "none";
    for (const k of liste) {
      if (geladen.has(k.bild) || (k.z === 15 && !nah) || k.x > x0 + b || k.x + k.g < x0 || k.y > y0 + h || k.y + k.g < y0) continue;
      geladen.add(k.bild);
      // Ein Hauch Überlappung verhindert Fugen.
      (k.z === 15 ? fein : grob).append(form("image", { href: k.bild, x: k.x, y: k.y, width: k.g + k.g / 256, height: k.g + k.g / 256 }));
    }
    for (const [id, c] of kreise) {
      const an = gewaehlt.has(id);
      c.setAttribute("r", (an ? 7 : nah ? 5 : 3) * px);
      c.setAttribute("stroke-width", px * (an || nah ? 1.5 : 0.5));
      c.setAttribute("class", an ? "an" : "");
    }
    punkte.append(...[...gewaehlt].map(id => kreise.get(id)));
  }
  function passe(orte, rand, mindestens) {
    const { width, height } = svg.getBoundingClientRect(), xs = orte.map(o => o[0]), ys = orte.map(o => o[1]);
    const [l, r, o, u] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    sicht = { x: (l + r) / 2, y: (o + u) / 2, b: Math.max(r - l, (u - o) * (width / height || 1), mindestens / rand) * rand };
    male();
  }
  const ganz = () => { gewaehlt = new Set(); passe([...ort.values()], 1.08, 0); };
  svg.addEventListener("click", e => {
    const f = svg.getBoundingClientRect(), px = sicht.b / f.width;
    const x = sicht.x + (e.clientX - f.left - f.width / 2) * px, y = sicht.y + (e.clientY - f.top - f.height / 2) * px;
    const [naechstes] = haeuser.map(h => ({ h, d: Math.hypot(ort.get(h.id)[0] - x, ort.get(h.id)[1] - y) / px })).sort((a, b) => a.d - b.d);
    if (naechstes.d < 22) beiWahl(naechstes.h);
  });
  new ResizeObserver(male).observe(svg);
  ganz();
  return {
    ganz,
    zoome(faktor) { sicht.b = Math.min(Math.max(sicht.b * faktor, 300), 9000); male(); },
    zeige(ids) { gewaehlt = new Set(ids); if (ids.length) passe(ids.map(id => ort.get(id)), 1.3, 420); else ganz(); },
  };
}
