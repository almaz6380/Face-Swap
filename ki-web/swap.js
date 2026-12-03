// FaceReact KI-Gesicht direkt im Browser (ohne Server): InsightFace inswapper_128 + ArcFace + GPEN-256 per onnxruntime-web.
// Rechnet auf der Grafikeinheit (WebGPU), sonst auf dem Prozessor (WebAssembly). Gesichtspunkte kommen von MediaPipe.
const ORT_VER = new URLSearchParams(location.search).get("ort") || "1.31.1";
const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
const HF = "https://huggingface.co/";
export const MODELS = {
  arcface: { url: HF + "immich-app/buffalo_l/resolve/main/recognition/model.onnx", mb: 174 },
  swap16: { url: HF + "hacksider/deep-live-cam/resolve/main/inswapper_128_fp16.onnx", mb: 278 },
  swap32: { url: HF + "hacksider/deep-live-cam/resolve/main/inswapper_128.onnx", mb: 554 },
  gpen: { url: HF + "hacksider/deep-live-cam/resolve/main/gpen_bfr_256.onnx", mb: 76 },
};
const CACHE = "facereact-ki-models";

let ortPromise = null;
export function loadOrt() {
  return (ortPromise = ortPromise || new Promise((ok, err) => {
    if (window.ort) return ok(window.ort);
    const s = document.createElement("script");
    s.src = ORT_BASE + "ort.webgpu.min.js";
    s.onload = () => { window.ort.env.wasm.wasmPaths = ORT_BASE; ok(window.ort); };
    s.onerror = () => err(new Error("onnxruntime-web konnte nicht geladen werden"));
    document.head.appendChild(s);
  }));
}

export async function gpuInfo() {
  if (!navigator.gpu) return { webgpu: false };
  try {
    const a = await navigator.gpu.requestAdapter();
    if (!a) return { webgpu: false };
    const info = a.info || (a.requestAdapterInfo ? await a.requestAdapterInfo() : {});
    return { webgpu: true, f16: a.features.has("shader-f16"), vendor: info.vendor || "", arch: info.architecture || "",
      maxBuffer: a.limits.maxBufferSize, maxStorage: a.limits.maxStorageBufferBindingSize };
  } catch (e) { return { webgpu: false, error: String(e) }; }
}

// Modell laden: erst aus dem Gerätespeicher (Cache), sonst herunterladen (mit Fortschritt) und merken
export async function fetchModel(key, onProgress = () => {}) {
  const { url } = MODELS[key];
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { onProgress(1, true); return new Uint8Array(await hit.arrayBuffer()); } } catch {}
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download ${key}: HTTP ${res.status}`);
  const total = +res.headers.get("content-length") || MODELS[key].mb * 1e6;
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress(Math.min(1, got / total), false); }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  if (cache) try { await cache.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream" } })); } catch (e) { console.warn("Modell nicht gespeichert (Speicher voll?)", e); }
  return buf;
}
export async function dropModels() { try { await caches.delete(CACHE); } catch {} }

export async function session(bytes, ep) {
  const ort = await loadOrt();
  return ort.InferenceSession.create(bytes, { executionProviders: ep === "webgpu" ? ["webgpu", "wasm"] : ["wasm"], graphOptimizationLevel: "all" });
}

// ---------- Geometrie ----------
const ARC = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
const FFHQ = [[0.37691676, 0.46864664], [0.62285697, 0.46912813], [0.50123859, 0.61331904], [0.39308822, 0.72541100], [0.61150205, 0.72490465]];
export const TEMPLATES = {
  arc112: ARC,
  arc128: ARC.map(([x, y]) => [x + 8, y]),          // wie insightface norm_crop2 für 128 px
  ffhq256: FFHQ.map(([x, y]) => [x * 256, y * 256]),
};
// 5 Punkte aus MediaPipe (478 Punkte, normiert): Augenmitten (Iris), Nasenspitze, Mundwinkel – im Bild von links nach rechts
export function kpsFromLandmarks(lm, w, h) {
  const P = i => [lm[i].x !== undefined ? lm[i].x * w : lm[i][0] * w, lm[i].y !== undefined ? lm[i].y * h : lm[i][1] * h];
  const eyes = lm.length > 473 ? [P(468), P(473)] : [avg(P(33), P(133)), avg(P(362), P(263))];
  eyes.sort((a, b) => a[0] - b[0]);
  const mouth = [P(61), P(291)].sort((a, b) => a[0] - b[0]);
  return [eyes[0], eyes[1], P(1), mouth[0], mouth[1]];
}
const avg = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// Ähnlichkeitstransformation (Drehung, Größe, Verschiebung) von src nach dst, kleinste Quadrate → [a, b, tx, ty]
export function similarity(src, dst) {
  const n = src.length; let mx = 0, my = 0, qx = 0, qy = 0;
  for (let i = 0; i < n; i++) { mx += src[i][0]; my += src[i][1]; qx += dst[i][0]; qy += dst[i][1]; }
  mx /= n; my /= n; qx /= n; qy /= n;
  let sa = 0, sb = 0, ss = 0;
  for (let i = 0; i < n; i++) {
    const px = src[i][0] - mx, py = src[i][1] - my, dx = dst[i][0] - qx, dy = dst[i][1] - qy;
    sa += px * dx + py * dy; sb += px * dy - py * dx; ss += px * px + py * py;
  }
  const a = sa / ss, b = sb / ss;
  return [a, b, qx - (a * mx - b * my), qy - (b * mx + a * my)];
}
const invert = ([a, b, tx, ty]) => { const s = a * a + b * b, ia = a / s, ib = -b / s; return [ia, ib, -(ia * tx - ib * ty), -(ib * tx + ia * ty)]; };
const setT = (ctx, [a, b, tx, ty]) => ctx.setTransform(a, b, -b, a, tx, ty);

function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
export function crop(img, M, size) {
  const c = canvas(size, size), g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high"; setT(g, M); g.drawImage(img, 0, 0); return c;
}
// Bild → Tensor NCHW (RGB), (x/255 − mean)/std
function toTensor(ort, c, mean, std) {
  const { data } = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  const n = c.width * c.height, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[k * n + i] = (data[i * 4 + k] / 255 - mean) / std;
  return new ort.Tensor("float32", out, [1, 3, c.height, c.width]);
}
function fromTensor(t, size, mean, std, blendWith = null, keep = 0) {
  const c = canvas(size, size), g = c.getContext("2d"), img = g.createImageData(size, size), d = t.data, n = size * size;
  const base = blendWith ? blendWith.getContext("2d").getImageData(0, 0, size, size).data : null;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      let v = (d[k * n + i] * std + mean) * 255;
      if (base) v = base[i * 4 + k] * keep + v * (1 - keep);
      img.data[i * 4 + k] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}
// weiche Maske (Rand ausblenden), als Alpha in einem Canvas
const masks = {};
function softMask(size, pad, fall) {
  const k = `${size}/${pad}/${fall}`; if (masks[k]) return masks[k];
  const c = canvas(size, size), g = c.getContext("2d"), img = g.createImageData(size, size);
  const p = size * pad, f = size * fall;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.min(x - p, y - p, size - 1 - p - x, size - 1 - p - y);
    let a = Math.max(0, Math.min(1, d / f)); a = a * a * (3 - 2 * a);
    img.data[(y * size + x) * 4 + 3] = a * 255;
  }
  g.putImageData(img, 0, 0); return (masks[k] = c);
}
function pasteBack(ctx, patch, M, mask) {
  const m = canvas(patch.width, patch.height), g = m.getContext("2d");
  g.drawImage(patch, 0, 0); g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0);
  ctx.save(); setT(ctx, invert(M)); ctx.drawImage(m, 0, 0); ctx.restore();
}

// ---------- KI ----------
export class FaceSwapper {
  constructor() { this.timing = {}; }
  async init({ ep = "webgpu", fp16 = true, enhance = true, onStatus = () => {} } = {}) {
    const ort = this.ort = await loadOrt();
    const t = performance.now();
    const keys = ["arcface", fp16 ? "swap16" : "swap32"].concat(enhance ? ["gpen"] : []);
    const bytes = {};
    for (const k of keys) bytes[k] = await fetchModel(k, (p, cached) => onStatus(`${cached ? "Aus Speicher" : "Lade"} ${k} (${MODELS[k].mb} MB) … ${Math.round(p * 100)} %`));
    this.timing.download = performance.now() - t;
    const emap = new Float32Array(await (await fetch(new URL("emap.bin", import.meta.url))).arrayBuffer());
    this.emap = emap;
    const t2 = performance.now();
    onStatus("Starte KI (" + ep + ") …");
    const mk = async k => { try { return await session(bytes[k], ep); } catch (e) { throw new Error(`${k} (${ep}): ${e && e.message || e}`); } finally { delete bytes[k]; } };
    this.arc = await mk("arcface");
    this.sw = await mk(keys[1]);
    this.gpen = enhance ? await mk("gpen") : null;
    this.timing.init = performance.now() - t2;
    this.ep = ep;
  }
  // Identität aus dem Foto: ArcFace-Merkmal → inswapper-Eingang (mit emap umgerechnet, normiert)
  async setSource(img, kps) {
    const c = crop(img, similarity(kps, TEMPLATES.arc112), 112);
    const out = await this.arc.run({ [this.arc.inputNames[0]]: toTensor(this.ort, c, 0.5, 0.5) });
    const e = out[this.arc.outputNames[0]].data;
    let n = 0; for (const v of e) n += v * v; n = Math.sqrt(n);
    const lat = new Float32Array(512);
    for (let j = 0; j < 512; j++) { let s = 0; for (let i = 0; i < 512; i++) s += (e[i] / n) * this.emap[i * 512 + j]; lat[j] = s; }
    let m = 0; for (const v of lat) m += v * v; m = Math.sqrt(m);
    this.latent = new this.ort.Tensor("float32", lat.map(v => v / m), [1, 512]);
  }
  // Ein Bild: Gesicht an kps tauschen und (optional) nachschärfen; malt direkt in ctx
  async swap(ctx, kps) {
    const src = ctx.canvas;
    const M = similarity(kps, TEMPLATES.arc128);
    let t = performance.now();
    const res = await this.sw.run({ target: toTensor(this.ort, crop(src, M, 128), 0, 1), source: this.latent });
    const fake = fromTensor(res[this.sw.outputNames[0]], 128, 0, 1);
    this.timing.swap = performance.now() - t;
    pasteBack(ctx, fake, M, softMask(128, 0.08, 0.1));
    if (this.gpen) {
      t = performance.now();
      const Mf = similarity(kps, TEMPLATES.ffhq256), c = crop(src, Mf, 256);
      const r = await this.gpen.run({ [this.gpen.inputNames[0]]: toTensor(this.ort, c, 0.5, 0.5) });
      const sharp = fromTensor(r[this.gpen.outputNames[0]], 256, 0.5, 0.5, c, 0.25);
      pasteBack(ctx, sharp, Mf, softMask(256, 0.18, 0.12));
      this.timing.enhance = performance.now() - t;
    }
  }
}
