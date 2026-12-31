// Liest Alter und Tage aus den Lebensdaten, ohne Bezug zur Oberfläche. Im Zweifel lieber keine Angabe als eine falsche.
const MONATE = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
const MONAT = "(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)\\p{L}*\\.?";
const DATUM = `(\\d{1,2})\\.\\s?(?:(\\d{1,2})\\.|(${MONAT}))\\s?(\\d{4})`;
const lies = (t, m, wort, j) => ({ t: Number(t), m: m ? Number(m) : MONATE.indexOf(wort.slice(0, 3).toLowerCase()) + 1, j: Number(j) });

const GEBURT = new RegExp(`^(?:geb\\.?|jg\\.?|geboren)?\\s*(?:${DATUM}|(\\d{4}))(?!\\d)`, "iu");
const DEPORTATION = new RegExp(`^deport\\p{L}*[:.]?\\s+(?:am\\s+|im\\s+)?(?:${DATUM}|(?:${MONAT}\\s+)?(\\d{4}))(?!\\d)`, "iu");
const EREIGNIS = new RegExp(`(?<!\\p{L})(?:deport|ermord|verhaft|flucht|geflohen|interniert|eingewiesen|verlegt|tot|tod|gestorben|hingerichtet|enthauptet|erschossen|befreit|ausgewiesen|abgeschoben|emigriert)[^\\d]{0,30}?${DATUM}(?!\\d)`, "giu");
const ENDE = /^(?:ermordet|tot(?!\p{L})|gestorben|hingerichtet|enthauptet|erschossen|flucht in den tod|für tot erklärt|befreit|überlebt)/iu;

const datum = m => m[4] ? lies(m[1], m[2], m[3], m[4]) : { j: Number(m[5]) };
const IST_GEBURT = z => GEBURT.test(z) || /^geb/i.test(z);

export const geburtsname = p => p.z.map(z => /^geb\.?\s+(\p{Lu}[^\d]*)$/u.exec(z)?.[1].trim()).find(Boolean) ?? null;
export const nachname = p => p.n.replace(/\(.*?\)/g, " ").replace(/,.*$/, "").trim().split(/\s+/).at(-1);

export function geboren(p) {
  for (const z of p.z.slice(0, 3)) { const m = GEBURT.exec(z); if (m) { const d = datum(m); return d.j > 1840 && d.j <= 1945 ? d : null; } }
  return null;
}

// Alter bei der ersten Deportation: { jahre, genau }. Nichts, wenn die Quellen beim Geburtstag auseinandergehen.
export function alterBeiDeportation(p) {
  if (p.h?.some(h => /^Geburt/.test(h))) return null;
  const g = geboren(p), m = p.z.map(z => DEPORTATION.exec(z)).find(Boolean), erste = p.z.find(z => /deport/i.test(z));
  // Nennt die erste Deportation kein Jahr, gehört das Jahr zu einer späteren.
  if (!g || !m || !erste.startsWith(m[0])) return null;
  const d = datum(m), genau = Boolean(g.m && d.m);
  if (d.j < 1933 || d.j > 1945) return null;
  const jahre = d.j - g.j - (genau && (d.m < g.m || (d.m === g.m && d.t < g.t)) ? 1 : 0);
  return jahre >= 0 && jahre <= 105 ? { jahre, genau } : null;
}

export function alterText(p) {
  const a = alterBeiDeportation(p);
  if (!a) return null;
  if (!a.jahre) return "im ersten Lebensjahr deportiert";
  return `mit ${a.genau ? "" : "etwa "}${a.jahre} ${a.jahre === 1 ? "Jahr" : "Jahren"} deportiert`;
}

// Eine Zeile für die Liste: Jahrgang, Alter bei der Deportation oder erstes Ereignis, Ende.
export function kurz(p) {
  const g = geboren(p), alter = alterText(p), ereignisse = p.z.filter(z => !IST_GEBURT(z)), ende = ereignisse.findLast(z => ENDE.test(z));
  return [g && `Jahrgang ${g.j}`, alter ?? ereignisse.find(z => z !== ende), ende?.replace(/^\p{Ll}/u, b => b.toUpperCase())].filter(Boolean).join(" · ");
}

// Was an diesem Kalendertag geschah, aus dem Jahr mit den meisten Menschen: { jahr, eintraege: [{ p, zeile }] }.
export function anDiesemTag(personen, tag, monat) {
  const jahre = new Map();
  for (const p of personen) {
    if (p.h?.some(h => /^Tod/.test(h))) continue;
    for (const zeile of p.z) {
      if (IST_GEBURT(zeile)) continue;
      const fund = [...zeile.matchAll(EREIGNIS)].map(m => lies(m[1], m[2], m[3], m[4])).find(d => d.t === tag && d.m === monat && d.j >= 1933 && d.j <= 1945);
      if (!fund) continue;
      if (!jahre.has(fund.j)) jahre.set(fund.j, []);
      jahre.get(fund.j).push({ p, zeile });
      break;
    }
  }
  const [erstes] = [...jahre].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  return erstes ? { jahr: erstes[0], eintraege: erstes[1] } : null;
}

// Wer im selben Haus denselben Nachnamen trägt, steht zusammen, die Ältesten zuerst. Verwandtschaft ist damit nicht belegt.
export function haushalte(personen) {
  const jahr = p => geboren(p)?.j ?? 9999, gruppen = new Map();
  for (const p of personen) {
    const k = nachname(p).toLowerCase();
    if (!gruppen.has(k)) gruppen.set(k, []);
    gruppen.get(k).push(p);
  }
  return [...gruppen.values()].map(g => ({ name: nachname(g[0]), personen: [...g].sort((a, b) => jahr(a) - jahr(b)) }));
}
