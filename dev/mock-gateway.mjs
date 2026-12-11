#!/usr/bin/env node
// A fake HaryAI gateway for developing and testing the skill without spending
// balance. Run it, then point the skill at it:
//
//   node dev/mock-gateway.mjs            (port 8787, or PORT=...)
//   export HARYAI_BASE_URL=http://localhost:8787 HARYAI_KEY=mock HARYAI_POLL_SECONDS=1
//
// Images come back as a solid-colour PNG of the size asked for; a video task
// goes queued → running → succeeded and serves a tiny mp4 (made with ffmpeg
// when it's installed). A prompt containing MOCK_BALANCE answers 403 like a
// low balance; MOCK_POLICY makes a video task fail like a moderation refusal.
// Seed Audio (POST /api/v3/contents/generations) answers in the request, after
// spaces like the long-request keepalive; MOCK_FAIL sends its error after a 200.
// Every request is printed and appended to dev/mock.log (JSON lines).

import { createServer } from "node:http";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const PORT = Number(process.env.PORT || 8787);
const LOG = join(dirname(fileURLToPath(import.meta.url)), "mock.log");

// ---- a solid-colour PNG ------------------------------------------------------

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(w, h, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const TIER = { "1K": 1024, "1.5K": 1536, "2K": 2048, "4K": 4096 };
function dims({ size, aspect_ratio, image_size }) {
  if (typeof size === "string" && /^\d+x\d+$/.test(size)) return size.split("x").map(Number);
  const long = TIER[image_size || size] || 1024;
  const [a, b] = (aspect_ratio || "1:1").split(":").map(Number);
  return a >= b ? [long, Math.round((long * b) / a)] : [Math.round((long * a) / b), long];
}
const colour = (s) => [...Buffer.from(s || "x")].reduce((c, b, i) => ((c[i % 3] = (c[i % 3] * 31 + b) % 200 + 40), c), [90, 140, 200]);

// ---- a tiny mp4 -----------------------------------------------------------------

let MP4 = Buffer.from("mock video");
try {
  const f = join(tmpdir(), "haryai-mock.mp4");
  if (!existsSync(f)) execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=steelblue:s=320x180:d=1", "-pix_fmt", "yuv420p", f], { stdio: "ignore" });
  MP4 = readFileSync(f);
} catch {
  // no ffmpeg: the placeholder bytes still test the download path
}

// ---- server -------------------------------------------------------------------

const tasks = new Map();
const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "Content-Type": type });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
};

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const buf = Buffer.concat(chunks);
  const type = req.headers["content-type"] || "";
  if (type.includes("application/json")) return JSON.parse(buf.toString() || "{}");
  if (type.includes("multipart/form-data")) {
    // Enough of multipart for the fields and how many files were sent.
    const text = buf.toString("latin1");
    const fields = {};
    let files = 0;
    for (const part of text.split(/--[^\r\n]+\r\n/)) {
      const name = part.match(/name="([^"]+)"/)?.[1];
      if (!name) continue;
      if (/filename="/.test(part)) files++;
      else fields[name] = part.split("\r\n\r\n")[1]?.replace(/\r\n$/, "");
    }
    return { ...fields, files };
  }
  return {};
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const body = req.method === "POST" ? await readBody(req) : {};
  const entry = {
    at: new Date().toISOString(),
    method: req.method,
    path: url.pathname,
    client: req.headers["x-haryai-client"] || null,
    auth: !!req.headers.authorization,
    model: body.model,
    prompt: body.prompt || body.content?.find?.((c) => c.type === "text")?.text,
    fields: Object.fromEntries(Object.entries(body).filter(([k]) => !["prompt", "content", "image"].includes(k))),
    refs: (Array.isArray(body.image) ? body.image.length : body.image ? 1 : 0) + (body.files || 0) + (body.content?.filter?.((c) => c.type !== "text").length || 0),
  };
  console.log(JSON.stringify(entry));
  appendFileSync(LOG, JSON.stringify(entry) + "\n");

  if (url.pathname.startsWith("/files/")) return send(res, 200, MP4, "video/mp4");
  if (!req.headers.authorization) return send(res, 401, { error: { message: "missing key", code: "" } });
  if (String(entry.prompt || "").includes("MOCK_BALANCE")) return send(res, 403, { error: { message: "user quota is not enough", type: "new_api_error", code: "insufficient_user_quota" } });

  if (req.method === "POST" && (url.pathname === "/v1/images/generations" || url.pathname === "/v1/images/edits")) {
    const [w, h] = dims(body);
    const n = body.size !== undefined && body.n ? Number(body.n) : 1;
    const img = png(w, h, colour(entry.prompt)).toString("base64");
    return send(res, 200, { created: Date.now() / 1000, data: Array.from({ length: n }, () => ({ b64_json: img, size: `${w}x${h}` })) });
  }
  if (req.method === "POST" && url.pathname === "/api/v3/contents/generations") {
    const roles = (body.content || []).map((c) => c.role).filter(Boolean);
    const id = `mock-audio-${Date.now().toString(36)}`;
    const file = (n) => `http://localhost:${PORT}/files/${id}-${n}`;
    const reply = String(entry.prompt || "").includes("MOCK_FAIL")
      ? { error: { code: "InputTextSensitiveContentDetected", message: "The input text may contain sensitive content." } }
      : {
          id,
          model: body.model,
          created: Math.floor(Date.now() / 1000),
          content: {
            audios: roles.includes("separate_audio")
              ? [{ url: file("1.mp3"), type: "speaker", description: "all voices" }, { url: file("2.mp3"), type: "sfx", description: "everything else" }]
              : [{ url: file("1.mp3") }],
            ...(body.include?.includes("video_url") ? { video_url: file("v.mp4") } : {}),
            ...(body.include?.includes("subtitles.srt") ? { subtitles: [{ format: "srt", url: file("s.srt") }] } : {}),
            ...(body.include?.includes("subtitles_source.srt") ? { subtitles_source: [{ format: "srt", url: file("src.srt") }] } : {}),
          },
          output_format: body.output_format || "wav",
          usage: { duration_ms: roles.includes("separate_audio") ? 8120 : 4086, final_duration_ms: 4086 },
        };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write("   \n  ");
    return setTimeout(() => res.end(JSON.stringify(reply)), 300);
  }
  if (req.method === "POST" && url.pathname === "/api/v3/contents/generations/tasks") {
    const id = `mock-${Date.now().toString(36)}`;
    tasks.set(id, { polls: 0, fail: String(entry.prompt || "").includes("MOCK_POLICY"), model: entry.fields?.model, duration: entry.fields?.duration });
    return send(res, 200, { id });
  }
  const m = url.pathname.match(/^\/api\/v3\/contents\/generations\/tasks\/([\w-]+)$/);
  if (req.method === "GET" && m) {
    const t = tasks.get(m[1]);
    if (!t) return send(res, 404, { error: { message: "task not found" } });
    t.polls++;
    if (t.polls === 1) return send(res, 200, { id: m[1], status: "queued" });
    if (t.polls === 2) return send(res, 200, { id: m[1], status: "running" });
    if (t.fail) return send(res, 200, { id: m[1], status: "failed", error: { code: "OutputVideoSensitiveContentDetected", message: "The output video may contain sensitive content." } });
    return send(res, 200, { id: m[1], model: t.model, status: "succeeded", duration: t.duration, content: { video_url: `http://localhost:${PORT}/files/${m[1]}.mp4` } });
  }
  send(res, 404, { error: { message: `mock has no ${req.method} ${url.pathname}` } });
}).listen(PORT, () => console.log(`mock HaryAI gateway on http://localhost:${PORT} (log: ${LOG})`));
