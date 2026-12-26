#!/usr/bin/env node
// Free tools around a video: they run on this computer, need no key and call
// no model. Node 18 or later; all but `time` and `board` need ffmpeg.
//
//   node tools.mjs frames <video> [--at 2.5]... [--every 1] [--out dir]      first and last frame, or the ones asked for
//   node tools.mjs split <image> --grid <rows>x<columns> [--out dir]         a grid image into its panels
//   node tools.mjs palette <image or video> [--at 2.5] [--colors 5]          main colours, and a line for the prompt
//   node tools.mjs time <file or -> [--lang en] [--clip 10] [--pace 150]     how long a script takes to say, split into clips
//   node tools.mjs board <shots.json or -> [--lang en]                       a link to the shot list as an editable storyboard
//
// The same tools for a person: https://haryai.com/en/free-tools

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";

import { BOARD_RATIOS, BY_CHARACTER, MAX_SHOTS, PACE, PALETTE_LINE, boardHash, clips, count, cuts, evenness, nameOf, palette, spans } from "./free-tools.mjs";

const PAGES = ["en", "zh", "zh-hk", "ja", "ko", "es", "pt-br"];
const MAX_FRAMES = 200;
const die = (msg) => { console.error(msg); process.exit(1); };

const [cmd, ...rest] = process.argv.slice(2);
const o = { at: [] };
const pos = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a === "--at") o.at.push(rest[++i]);
  else if (a.startsWith("--")) o[a.slice(2)] = rest[++i];
  else pos.push(a);
}
const src = pos[0];
const number = (name, fallback) => {
  if (o[name] === undefined) return fallback;
  const n = Number(o[name]);
  return n > 0 ? n : die(`--${name} must be a number above 0`);
};

function ff(args, encoding) {
  try {
    return execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", ...args], { encoding, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    if (e.code === "ENOENT") die(`This needs ffmpeg, which isn't installed. The user can do the same in the browser, with nothing uploaded: https://haryai.com/en/free-tools`);
    die(`ffmpeg couldn't do it: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  }
}
function probe(file) {
  let out;
  try {
    out = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    if (e.code === "ENOENT") die(`This needs ffmpeg, which isn't installed. The user can do the same in the browser, with nothing uploaded: https://haryai.com/en/free-tools`);
    die(`Can't read ${file}: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  }
  if (!out.streams?.[0]) die(`${file} has no picture in it`);
  return { seconds: Number(out.format?.duration) || 0 };
}
/** One picture as RGBA, at most `side` pixels on its longer side. */
function pixels(file, side, at) {
  const png = ff([...(at ? ["-ss", String(at)] : []), "-i", file, "-frames:v", "1", "-vf", `scale=w='min(${side},iw)':h='min(${side},ih)':force_original_aspect_ratio=decrease`, "-f", "image2pipe", "-c:v", "pam", "-pix_fmt", "rgba", "-"]);
  // PAM: a short text header with the size, then the raw pixels.
  const end = png.indexOf("ENDHDR\n") + 7;
  const head = png.subarray(0, end).toString();
  return { data: png.subarray(end), width: Number(head.match(/WIDTH (\d+)/)[1]), height: Number(head.match(/HEIGHT (\d+)/)[1]) };
}
const need = () => (!src ? die("Which file? See the top of tools.mjs.") : existsSync(src) ? src : die(`No file ${src}`));
const input = () => (src === "-" ? readFileSync(0, "utf8") : readFileSync(need(), "utf8"));
const folder = () => { const dir = o.out || "."; mkdirSync(dir, { recursive: true }); return dir; };
const stem = () => basename(src, extname(src));

if (cmd === "frames") {
  const { seconds } = probe(need());
  const dir = folder();
  const save = (name, args) => { const file = join(dir, `${stem()}-${name}.png`); ff([...args, file]); console.log(existsSync(file) ? file : `nothing at ${name}`); };
  if (o.every) {
    const every = number("every");
    const n = Math.min(MAX_FRAMES, Math.ceil(seconds / every - 1e-6));
    for (let i = 0; i < n; i++) save(String(i + 1).padStart(3, "0"), ["-ss", String(i * every), "-i", src, "-frames:v", "1"]);
  } else if (o.at.length) for (const t of o.at) Number(t) >= 0 && Number(t) < seconds ? save(`${t}s`, ["-ss", t, "-i", src, "-frames:v", "1"]) : die(`--at ${t}: the video is ${seconds} s long`);
  else {
    save("first-frame", ["-i", src, "-frames:v", "1"]);
    // Every frame of the last seconds over the same file: what stays is the very last one.
    save("last-frame", ["-sseof", "-3", "-i", src, "-update", "1"]);
  }
} else if (cmd === "split") {
  need();
  const [rows, cols] = (o.grid || "").split("x").map(Number);
  if (!(rows >= 1 && cols >= 1 && rows <= 12 && cols <= 12)) die("--grid <rows>x<columns>, for example 3x3");
  const full = pixels(src, 100_000);
  const small = pixels(src, 1600);
  const k = small.width / full.width;
  const even = evenness(small);
  const cut = (lines, n, size) => spans(cuts(lines, n).map((c) => ({ from: Math.round(c.from / k), to: Math.round(c.to / k) })), size);
  const dir = folder();
  let n = 0;
  for (const [top, bottom] of cut(even.rows, rows, full.height))
    for (const [left, right] of cut(even.cols, cols, full.width)) {
      const file = join(dir, `${stem()}-${String(++n).padStart(2, "0")}.png`);
      ff(["-i", src, "-frames:v", "1", "-vf", `crop=${right - left}:${bottom - top}:${left}:${top}:exact=1`, "-pix_fmt", "rgb24", "-update", "1", file]);
      console.log(`${file}  ${right - left}x${bottom - top}`);
    }
} else if (cmd === "palette") {
  const { data } = pixels(need(), 240, o.at[0]);
  const colors = palette(data, Math.min(8, Math.round(number("colors", 5)))).map((c) => {
    const { hue, tone } = nameOf(c.hex);
    return { ...c, name: tone ? `${tone} ${hue}` : hue };
  });
  for (const c of colors) console.log(`${c.hex}  ${c.name}, ${Math.round(c.share * 100)}%`);
  console.log(PALETTE_LINE.replace("{colors}", colors.map((c) => `${c.name} ${c.hex}`).join(", ")));
} else if (cmd === "time") {
  const lang = o.lang || "en";
  const byCharacter = BY_CHARACTER.includes(lang);
  const pace = number("pace", PACE[lang]) ?? die(`No usual pace for ${lang}: pass --pace <words a minute>`);
  const clip = number("clip", 10);
  const seconds = (s) => (count(s, byCharacter) / pace) * 60;
  const text = input();
  console.log(`${seconds(text).toFixed(1)} s to say, ${Math.round(count(text, byCharacter))} ${byCharacter ? "characters" : "words"} at ${pace} a minute, pauses not included`);
  for (const [i, c] of clips(text, clip, seconds).entries()) console.log(`clip ${i + 1}  ${c.seconds.toFixed(1)} s${c.seconds > clip ? `  TOO LONG for ${clip} s: shorten this sentence` : ""}\n  ${c.lines.join(byCharacter && lang !== "ko" ? "" : " ")}`);
} else if (cmd === "board") {
  let b;
  try { b = JSON.parse(input()); } catch (e) { die(`Not JSON: ${e.message}`); }
  if (!Array.isArray(b.shots) || !b.shots.length || b.shots.length > MAX_SHOTS) die(`"shots" must be a list of 1 to ${MAX_SHOTS}: {"project", "ratio", "shots": [{"framing", "action", "seconds"}]}`);
  if (b.ratio && !BOARD_RATIOS.includes(b.ratio)) die(`"ratio" is one of ${BOARD_RATIOS.join(", ")}`);
  const lang = o.lang || "en";
  if (!PAGES.includes(lang)) die(`--lang is one of ${PAGES.join(", ")}`);
  console.log(`https://haryai.com/${lang}/storyboard-template${boardHash({ project: b.project, ratio: b.ratio, shots: b.shots.map(({ framing, action, seconds }) => ({ framing, action, seconds })) })}`);
} else die("Commands: frames, split, palette, time, board. See the top of this file.");
