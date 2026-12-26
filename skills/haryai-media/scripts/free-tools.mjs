// Generated from haryai.com's source (haryai-geo/build/plugins.mts). Don't edit.

/** A picture's main colours: k-means in OKLab, where distance is close to
 *  what an eye sees. The same function made content/free-tools/palettes.json. */

const linear = (v        ) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v        ) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));

export function toLab(r        , g        , b        )      {
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toHex([L, a, b]     ) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return "#" + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => gamma(v).toString(16).padStart(2, "0")).join("");
}

// Colour counts for more than brightness: by plain distance the greys of a
// street swallow the one orange thing in it.
const CHROMA = 9;
const far = (p     , q     ) => (p[0] - q[0]) ** 2 + CHROMA * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);

/** `data` is RGBA. Dark to light. */
export function palette(data                   , n        )           {
  const px        = [];
  const step = Math.max(1, Math.floor(data.length / 4 / 12_000)) * 4;
  for (let i = 0; i < data.length; i += step) if (data[i + 3] > 127) px.push(toLab(data[i], data[i + 1], data[i + 2]));
  if (!px.length) return [];
  // Start from colours far apart, so a small accent gets its own swatch.
  const mean = px.reduce     ((s, p) => [s[0] + p[0] / px.length, s[1] + p[1] / px.length, s[2] + p[2] / px.length], [0, 0, 0]);
  const centers        = [px.reduce((a, p) => (far(p, mean) < far(a, mean) ? p : a))];
  while (centers.length < n) {
    const d = px.map((p) => Math.min(...centers.map((c) => far(p, c))));
    // The 99th percentile rather than the farthest: a stray pixel isn't a colour,
    // one patch in a hundred is.
    const at = [...d.keys()].sort((a, b) => d[a] - d[b])[Math.floor(px.length * 0.99)];
    if (d[at] < 1e-4) break;
    centers.push(px[at]);
  }
  let groups          = [];
  for (let round = 0; round < 14; round++) {
    groups = centers.map(() => []);
    for (const p of px) {
      let best = 0;
      for (let k = 1; k < centers.length; k++) if (far(p, centers[k]) < far(p, centers[best])) best = k;
      groups[best].push(p);
    }
    groups.forEach((g, k) => { if (g.length) centers[k] = [0, 1, 2].map((j) => g.reduce((s, p) => s + p[j], 0) / g.length)       ; });
  }
  return centers
    .map((c, k) => ({ L: c[0], hex: toHex(c), share: groups[k].length / px.length }))
    .filter((c) => c.share > 0)
    .sort((a, b) => a.L - b.L)
    .map(({ hex, share }) => ({ hex, share }));
}

export const HUES = ["black", "grey", "white", "red", "orange", "brown", "yellow", "green", "teal", "blue", "purple", "pink", "beige"]         ;

/** The everyday name of a colour, and whether it is a dark or a light one. */
export function nameOf(hex        )                                              {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [L, a, bb] = toLab(r, g, b);
  const c = Math.hypot(a, bb);
  const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
  if (L < 0.2) return { hue: "black", tone: null };
  if (L < 0.42 && c >= 0.014 && h >= 35 && h < 95) return { hue: "brown", tone: "dark" };
  if (c < 0.026) return L > 0.93 ? { hue: "white", tone: null } : { hue: "grey", tone: L < 0.42 ? "dark" : L > 0.78 ? "light" : null };
  const warm = h >= 35 && h < 95;
  if (h >= 35 && h < 115 && L > 0.66 && c < 0.075) return { hue: "beige", tone: null };
  if (warm && ((L < 0.62 && (c < 0.13 || L < 0.5)) || (L < 0.67 && c < 0.075))) return { hue: "brown", tone: L < 0.38 ? "dark" : null };
  const hue      = h < 12 || h >= 340 ? "pink" : h < 35 ? "red" : h < 72 ? "orange" : h < 112 ? "yellow" : h < 160 ? "green" : h < 215 ? "teal" : h < 280 ? "blue" : "purple";
  return { hue: hue === "pink" && L < 0.55 ? "red" : hue, tone: L < 0.42 ? "dark" : L > 0.8 ? "light" : null };
}

/** Where a picture made of panels is cut: `from`–`to` is the gap between two
 *  panels, thrown away; the same number twice is a plain cut. */

/** Even cuts along one side, each moved onto the plain strip nearest to it
 *  (the gutter a contact sheet or an AI grid has), when there is one.
 *  `lines` holds how uneven each pixel row (or column) is. */
export function cuts(lines              , n        )        {
  const size = lines.length;
  const cell = size / n;
  const plain = 6;
  return Array.from({ length: n - 1 }, (_, i) => {
    const even = Math.round(cell * (i + 1));
    const reach = Math.floor(cell * 0.42);
    for (let d = 0; d <= reach; d++) {
      for (const at of [even + d, even - d]) {
        if (at <= 0 || at >= size - 1 || lines[at] > plain) continue;
        let from = at;
        let to = at;
        while (from > 0 && lines[from - 1] <= plain) from--;
        while (to < size && lines[to] <= plain) to++;
        // A wide plain area is part of a picture (a sky, a wall), not a gutter.
        if (to - from <= cell * 0.12) return { from, to };
      }
    }
    return { from: even, to: even };
  });
}

/** How far each row and each column is from one flat colour (mean deviation, 0–255). */
export function evenness({ data, width, height }                                              )                                             {
  const measure = (count        , length        , at                                  ) =>
    Float32Array.from({ length: count }, (_, i) => {
      let worst = 0;
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let j = 0; j < length; j++) sum += data[at(i, j) + ch];
        const mean = sum / length;
        let off = 0;
        for (let j = 0; j < length; j++) off += Math.abs(data[at(i, j) + ch] - mean);
        worst = Math.max(worst, off / length);
      }
      return worst;
    });
  return { rows: measure(height, width, (y, x) => (y * width + x) * 4), cols: measure(width, height, (x, y) => (y * width + x) * 4) };
}

/** Cuts to the panels' extents along one side. */
export const spans = (c       , size        )                     =>
  [...c, { from: size, to: size }].map((x, i) => [i ? c[i - 1].to : 0, x.from]);

/** Reading time of a script, line by line, and which lines fit one clip. */

const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힣]/g;

/** Languages counted by character, and a normal speaking pace for each:
 *  words a minute, or characters a minute for these. */
export const BY_CHARACTER = ["zh", "zh-hk", "ja", "ko"];
export const PACE                         = { en: 150, es: 150, "pt-br": 150, zh: 240, "zh-hk": 240, ja: 300, ko: 300 };

/** Characters where the language counts them (a Latin word or a number inside
 *  is two), words elsewhere. */
export function count(text        , byCharacter         )         {
  const rest = text.replace(CJK, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’.,-]*/gu)?.length ?? 0;
  const chars = text.match(CJK)?.length ?? 0;
  return byCharacter ? chars + rest * 2 : rest + chars / 2;
}

/** One sentence each; a line break also ends one. */
export function sentences(text        )           {
  return text.split(/\n+/).flatMap((p) => p.match(/[^.!?。！？…]+[.!?。！？…]*["'”’」』）)]*|[.!?。！？…]+/g) ?? []).map((s) => s.trim()).filter(Boolean);
}

/** Sentences packed in order into clips of at most `max` seconds. A sentence
 *  longer than that stands alone, over the limit. */
export function clips(text        , max        , seconds                       )         {
  const out         = [];
  for (const s of sentences(text)) {
    const t = seconds(s);
    const last = out.at(-1);
    if (last && last.seconds + t <= max) { last.lines.push(s); last.seconds += t; } else out.push({ lines: [s], seconds: t });
  }
  return out;
}

/** A storyboard carried in a link: an agent writes the shot list, the link
 *  opens /storyboard-template with it filled in. It sits after the #, which a
 *  browser never sends to a server. */

export const BOARD_RATIOS = ["16:9", "9:16", "1:1", "2.39:1"];
export const MAX_SHOTS = 60;

export function boardHash(b       )         {
  const bytes = new TextEncoder().encode(JSON.stringify(b));
  return "#board=" + btoa(Array.from(bytes, (x) => String.fromCharCode(x)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The board in a page's hash, or null: anything malformed is left out. */
export function readBoard(hash        )               {
  const code = hash.match(/^#board=([\w-]+)$/)?.[1];
  if (!code) return null;
  try {
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
    if (!Array.isArray(raw?.shots)) return null;
    const text = (v         ) => (typeof v === "string" ? v.slice(0, 600) : undefined);
    return {
      project: text(raw.project),
      ratio: BOARD_RATIOS.includes(raw.ratio) ? raw.ratio : undefined,
      shots: raw.shots.slice(0, MAX_SHOTS).map((s                                ) => ({
        framing: text(s?.framing),
        action: text(s?.action),
        seconds: Number(s?.seconds) > 0 ? Number(s .seconds) : undefined,
        // Only pictures made here: a link can't make the page load from elsewhere.
        picture: typeof s?.picture === "string" && s.picture.startsWith("https://media.haryai.com/") ? s.picture : undefined,
      })),
    };
  } catch {
    return null;
  }
}

export const PALETTE_LINE = "Color palette: {colors}. Keep to these colors throughout.";
