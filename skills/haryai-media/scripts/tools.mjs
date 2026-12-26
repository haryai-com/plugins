#!/usr/bin/env node
// Free tools around a video: they run on this computer, need no key and call
// no model. Node 18 or later; all but `time` and `board` need ffmpeg.
//
//   node tools.mjs frames <video> [--at 2.5]... [--every 1] [--out dir]      first and last frame, or the ones asked for
//   node tools.mjs split <image> --grid <rows>x<columns> [--out dir]         a grid image into its panels
//   node tools.mjs palette <image or video> [--at 2.5] [--colors 5]          main colours, and a line for the prompt
//   node tools.mjs time <file or -> [--lang en] [--clip 10] [--pace 150]     how long a script takes to say, split into clips
//   node tools.mjs board <shots.json or -> [--lang en]                       a link to the shot list as an editable storyboard
//   node tools.mjs fit <image or video> --to 1080x1920 [--how crop|bars|blur] [--keep 0.5,0.5] [--out file]   another shape; --keep: which part, from left,top to right,bottom
//   node tools.mjs safe <image or video> [--app all|tiktok|reels|shorts] [--at 2.5] [--out file]              a vertical frame with what the app covers painted orange
//   node tools.mjs join <clip> <clip>... [--how bars|crop] [--out film.mp4]  clips into one MP4 in the first one's size
//
// The same tools for a person: https://haryai.com/en/free-tools

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, extname, join } from "node:path";

import { BOARD_RATIOS, BY_CHARACTER, LOOK, MAX_SHOTS, PACE, PALETTE_LINE, SAFE_H, SAFE_W, ZONES, boardHash, clips, count, covered, cropBox, cuts, evenness, insideBox, nameOf, palette, samePicture, spans } from "./free-tools.mjs";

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
    out = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration:stream_side_data=rotation:format=duration,format_name", "-of", "json", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    if (e.code === "ENOENT") die(`This needs ffmpeg, which isn't installed. The user can do the same in the browser, with nothing uploaded: https://haryai.com/en/free-tools`);
    die(`Can't read ${file}: ${String(e.stderr || e.message).trim().slice(0, 300)}`);
  }
  if (!out.streams?.[0]) die(`${file} has no picture in it`);
  const [v] = out.streams;
  const turned = v.side_data_list?.some((d) => Math.abs(d.rotation) === 90);
  return {
    seconds: Number(out.format?.duration) || 0, pictures: Number(v.duration) || Number(out.format?.duration) || 0, still: /image2|_pipe|^gif$/.test(out.format?.format_name),
    width: turned ? v.height : v.width, height: turned ? v.width : v.height,
  };
}
/** One picture as RGBA, at most `side` pixels on its longer side. */
function pixels(file, side, at) {
  const png = ff([...(at ? ["-ss", String(at)] : []), "-i", file, "-frames:v", "1", "-vf", `scale=w='min(${side},iw)':h='min(${side},ih)':force_original_aspect_ratio=decrease`, "-f", "image2pipe", "-c:v", "pam", "-pix_fmt", "rgba", "-"]);
  // PAM: a short text header with the size, then the raw pixels.
  const end = png.indexOf("ENDHDR\n") + 7;
  const head = png.subarray(0, end).toString();
  return { data: png.subarray(end), width: Number(head.match(/WIDTH (\d+)/)[1]), height: Number(head.match(/HEIGHT (\d+)/)[1]) };
}
/** How long a video's first frame is shown, in seconds. */
function frameOf(file) {
  const [a, b] = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-read_intervals", "%+2", "-show_entries", "packet=pts_time", "-of", "csv=p=0", file], { encoding: "utf8" }).split("\n").map(parseFloat).filter(Number.isFinite).sort((x, y) => x - y);
  return b > a ? b - a : 0;
}
const X264 = ["-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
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
} else if (cmd === "fit") {
  const v = probe(need());
  const [w, h] = (o.to || "").split("x").map(Number);
  if (!(w >= 16 && h >= 16 && w % 2 === 0 && h % 2 === 0)) die("--to <width>x<height> in even numbers, for example 1080x1920");
  const how = o.how || "crop";
  if (!["crop", "bars", "blur"].includes(how)) die("--how is crop, bars or blur");
  const [px, py] = (o.keep || "0.5,0.5").split(",").map(Number);
  if (!(px >= 0 && px <= 1 && py >= 0 && py <= 1)) die("--keep <x>,<y> from 0 to 1, for example 0.3,0.5");
  const c = cropBox(v.width, v.height, w, h, px, py);
  const b = insideBox(v.width, v.height, w, h);
  const crop = `crop=${c.w}:${c.h}:${c.x}:${c.y}:exact=1,scale=${w}:${h}:flags=lanczos`;
  const filter = {
    crop, bars: `scale=${b.w}:${b.h}:flags=lanczos,pad=${w}:${h}:${b.x}:${b.y}:black`,
    blur: `split[a][b];[a]${crop},scale=${Math.ceil(w / 16) * 2}:-2,gblur=sigma=${(Math.max(w, h) / 320).toFixed(2)},scale=${w}:${h},eq=brightness=-0.08[ground];[b]scale=${b.w}:${b.h}:flags=lanczos[whole];[ground][whole]overlay=${b.x}:${b.y}`,
  }[how];
  const file = o.out || `${stem()}-${w}x${h}${v.still ? ".png" : ".mp4"}`;
  ff(["-i", src, "-filter_complex", `${filter},setsar=1`, ...(v.still ? ["-frames:v", "1", "-update", "1"] : [...X264, "-c:a", "aac", "-b:a", "192k"]), file]);
  console.log(`${file}  ${w}x${h}`);
} else if (cmd === "safe") {
  probe(need());
  const app = o.app || "all";
  const z = ZONES[app] ?? die(`--app is one of ${Object.keys(ZONES).join(", ")}`);
  const file = o.out || `${stem()}-safe-${app}.png`;
  const boxes = covered(z).map(([x, y, w, h]) => `drawbox=${x}:${y}:${w}:${h}:color=0xf04e0c@0.5:t=fill`).join(",");
  ff([...(o.at[0] ? ["-ss", o.at[0]] : []), "-i", src, "-frames:v", "1", "-vf", `scale=${SAFE_W}:${SAFE_H}:force_original_aspect_ratio=decrease,pad=${SAFE_W}:${SAFE_H}:-1:-1:black,format=rgb24,${boxes}`, "-update", "1", file]);
  console.log(`${file}  orange is covered by the app: look at it for faces, text and products`);
  console.log(`In a ${SAFE_W}x${SAFE_H} frame, stay ${z.top} px from the top, ${z.bottom} from the bottom, ${z.left} from the left and ${z.right} from the right${z.corner ? ` (${z.corner.right} below y=${z.corner.from})` : ""}. The platforms' own numbers for ads.`);
} else if (cmd === "join") {
  if (pos.length < 2) die("Which clips? At least two, in order.");
  const how = o.how || "bars";
  if (!["bars", "crop"].includes(how)) die("--how is bars or crop");
  const all = pos.map((file) => {
    if (!existsSync(file)) die(`No file ${file}`);
    const sound = execFileSync("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=index", "-of", "csv=p=0", file], { encoding: "utf8" }).trim();
    return { file, ...probe(file), sound: !!sound };
  });
  const [w, h] = [all[0].width & ~1, all[0].height & ~1];
  // The last picture of one clip and the first of the next, small and raw.
  const look = (args) => ff([...args, "-an", "-vf", `scale=${LOOK.join(":")}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).subarray(-LOOK[0] * LOOK[1] * 3);
  const again = all.map((x, i) => i > 0 && Math.abs(all[i - 1].width / all[i - 1].height - x.width / x.height) <= 0.02
    && samePicture(look(["-sseof", "-1", "-i", all[i - 1].file]), look(["-i", x.file, "-frames:v", "1"]), 3));
  const sound = all.some((x) => x.sound);
  const parts = all.map((x, i) => {
    const size = how === "crop" ? `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}` : `scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${w}:${h}:-1:-1:black`;
    const frame = again[i] ? frameOf(x.file) : 0;
    const seconds = (x.pictures - frame).toFixed(6);
    const picture = `[${i}:v:0]${again[i] ? "trim=start_frame=1," : ""}setpts=PTS-STARTPTS,${size},setsar=1,format=yuv420p[v${i}]`;
    if (!sound) return picture;
    return `${picture};${x.sound ? `[${i}:a:0]atrim=start=${frame},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=duration=${seconds}` : `anullsrc=r=48000:cl=stereo,atrim=duration=${seconds}`}[a${i}]`;
  });
  const file = o.out || "film.mp4";
  if (pos.includes(file)) die(`--out ${file} is one of the clips`);
  ff([...pos.flatMap((f) => ["-i", f]), "-filter_complex", `${parts.join(";")};${all.map((_, i) => `[v${i}]${sound ? `[a${i}]` : ""}`).join("")}concat=n=${all.length}:v=1:a=${sound ? 1 : 0}[v]${sound ? "[a]" : ""}`, "-map", "[v]", ...(sound ? ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"] : []), ...X264, file]);
  console.log(`${file}  ${w}x${h}, ${probe(file).seconds.toFixed(1)} s`);
  again.forEach((x, i) => { if (x) console.log(`${basename(pos[i])} starts on the last frame of ${basename(pos[i - 1])}: that frame is shown once`); });
} else die("Commands: frames, split, palette, time, board, fit, safe, join. See the top of this file.");
