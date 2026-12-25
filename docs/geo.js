// Geografie ohne Bezug zur Oberfläche: Web-Mercator-Kacheln und Entfernungen.
export function kachel([breite, laenge], zoom) {
  const n = 2 ** zoom, b = breite * Math.PI / 180;
  return [(laenge + 180) / 360 * n, (1 - Math.asinh(Math.tan(b)) / Math.PI) / 2 * n];
}

export function meter([b1, l1], [b2, l2]) {
  const r = Math.PI / 180, x = (l2 - l1) * r * Math.cos((b1 + b2) / 2 * r), y = (b2 - b1) * r;
  return Math.hypot(x, y) * 6371000;
}
