"""FaceReact KI-Server: tauscht in einem fertigen Reaktionsvideo dein Gesicht gegen das Gesicht aus einem Foto.

Ablauf: FaceReact lädt Foto + Video (+ ein Bild deines echten Gesichts) hoch, der Server tauscht Bild für Bild
(InsightFace inswapper, danach GFPGAN für scharfe Details), behält den Ton und liefert ein MP4 zurück.
Getauscht wird nur das Gesicht, das zu deinem Referenzbild passt; Gesichter im TikTok-Video bleiben unverändert.
Läuft auf CPU (kostenloser Hugging-Face-Space) und automatisch schneller auf einer Grafikkarte.
"""
import json
import os
import queue
import shutil
import subprocess
import threading
import time
import uuid

import cv2
import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from insightface.app import FaceAnalysis
from insightface.app.common import Face
from insightface.model_zoo import get_model
from insightface.utils import face_align

MODELS = os.environ.get("MODELS", "/models")
WORK = os.environ.get("WORK", "/tmp/facereact-jobs")
FPS = 25
SWAP_EVERY = int(os.environ.get("SWAP_EVERY", "3"))   # 1 = jedes Bild neu malen (Grafikkarte), 3 = CPU
VERIFY_EVERY = 15
MAX_SECONDS = 330
MAX_SIDE = 1280
KEEP_SECONDS = 2 * 3600
os.makedirs(WORK, exist_ok=True)

PROVIDERS = [p for p in ("CUDAExecutionProvider", "CPUExecutionProvider") if p in ort.get_available_providers()]
THREADS = os.cpu_count() or 2

analyser = FaceAnalysis(name="buffalo_l", root=MODELS, allowed_modules=["detection", "recognition"], providers=PROVIDERS)
analyser.prepare(ctx_id=0, det_size=(640, 640))
swapper = get_model(os.path.join(MODELS, "inswapper_128.onnx"), providers=PROVIDERS)
so = ort.SessionOptions()
so.intra_op_num_threads = THREADS
# Schärfer: GPEN-256 (schnell genug für CPU); GFPGAN (512) nur, wenn ENHANCER=gfpgan_1.4 gesetzt ist
ENH_NAME = os.environ.get("ENHANCER", "gpen_bfr_256")
enhancer = ort.InferenceSession(os.path.join(MODELS, ENH_NAME + ".onnx"), so, providers=PROVIDERS)
ENH_IN = enhancer.get_inputs()[0].name
ENH_SIZE = enhancer.get_inputs()[0].shape[2] if isinstance(enhancer.get_inputs()[0].shape[2], int) else 512

# FFHQ-Ausrichtung (darauf wurden GPEN/GFPGAN trainiert), 5 Punkte: Augen, Nase, Mundwinkel
FFHQ = np.array([[0.37691676, 0.46864664], [0.62285697, 0.46912813], [0.50123859, 0.61331904],
                 [0.39308822, 0.72541100], [0.61150205, 0.72490465]], np.float32)


def _soft_mask(size, pad=0.1, blur=0.06):
    m = np.zeros((size, size), np.float32)
    p = int(size * pad)
    m[p:size - p, p:size - p] = 1
    return cv2.GaussianBlur(m, (0, 0), size * blur)


MASK_ENH = _soft_mask(ENH_SIZE)
MASK_SWAP = _soft_mask(128, pad=0.08, blur=0.05)


def paste(frame, img, M, mask):
    """Bild aus dem ausgerichteten Ausschnitt zurück ins Videobild setzen – nur im Bereich ums Gesicht (schnell)."""
    h, w = frame.shape[:2]
    s = img.shape[0]
    inv = cv2.invertAffineTransform(M)
    corners = np.array([[0, 0, 1], [s, 0, 1], [0, s, 1], [s, s, 1]], np.float32) @ inv.T
    x0, y0 = np.floor(corners.min(0)).astype(int) - 2
    x1, y1 = np.ceil(corners.max(0)).astype(int) + 2
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        return frame
    inv[:, 2] -= (x0, y0)
    size = (x1 - x0, y1 - y0)
    back = cv2.warpAffine(img, inv, size, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    m = cv2.warpAffine(mask, inv, size)[:, :, None]
    roi = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = (roi * (1 - m) + back * m).clip(0, 255).astype(np.uint8)
    return frame


def _m3(M):
    return np.vstack([M, [0, 0, 1]])


def estimate(kps, template):
    if template == "arc":
        return face_align.estimate_norm(kps, 128)
    M, _ = cv2.estimateAffinePartial2D(kps.astype(np.float32), FFHQ * ENH_SIZE, method=cv2.LMEDS)
    return M


def make_patch(frame, kps, latent, do_enhance):
    """Schlüsselbild: Gesicht aus dem Foto in Lage und Mimik des Zielgesichts malen (inswapper, 128 px),
    danach nachschärfen. Ergebnis ist ein ausgerichteter Ausschnitt, der auch in den Folgebildern passt."""
    M_arc = estimate(kps, "arc")
    aimg = cv2.warpAffine(frame, M_arc, (128, 128), borderValue=0.0)
    blob = cv2.dnn.blobFromImage(aimg, 1.0 / swapper.input_std, (128, 128), (swapper.input_mean,) * 3, swapRB=True)
    pred = swapper.session.run(swapper.output_names, {swapper.input_names[0]: blob, swapper.input_names[1]: latent})[0]
    fake = np.clip(255 * pred.transpose(0, 2, 3, 1)[0], 0, 255).astype(np.uint8)[:, :, ::-1]
    if not do_enhance:
        return fake, MASK_SWAP, "arc"
    M_ff = estimate(kps, "ff")
    if M_ff is None:
        return fake, MASK_SWAP, "arc"
    tmp = paste(frame.copy(), fake, M_arc, MASK_SWAP)
    crop = cv2.warpAffine(tmp, M_ff, (ENH_SIZE, ENH_SIZE), borderMode=cv2.BORDER_REFLECT)
    x = ((crop[:, :, ::-1].astype(np.float32) / 255.0 - 0.5) / 0.5).transpose(2, 0, 1)[None]
    y = enhancer.run(None, {ENH_IN: x})[0][0]
    y = ((np.clip(y, -1, 1) + 1) / 2).transpose(1, 2, 0)[:, :, ::-1] * 255.0
    y = (crop.astype(np.float32) * 0.25 + y * 0.75).clip(0, 255).astype(np.uint8)
    # Maske der Gesichtsfläche (aus dem 128er-Raum) in den Raum des Schärfers umrechnen: Haare/Hintergrund bleiben echt
    A = (_m3(M_ff) @ np.linalg.inv(_m3(M_arc)))[:2]
    mask = cv2.warpAffine(MASK_SWAP, A, (ENH_SIZE, ENH_SIZE))
    return y, mask, "ff"


def apply_patch(frame, kps, patch):
    img, mask, template = patch
    M = estimate(kps, template)
    return frame if M is None else paste(frame, img, M, mask)


def source_latent(src):
    lat = src.normed_embedding.reshape(1, -1) @ swapper.emap
    return (lat / np.linalg.norm(lat)).astype(np.float32)


def largest(faces):
    return max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1])) if faces else None


def iou(a, b):
    x1, y1, x2, y2 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    i = max(0, x2 - x1) * max(0, y2 - y1)
    u = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i
    return i / u if u > 0 else 0


def read_image(path):
    img = cv2.imread(path)
    if img is None:
        raise ValueError("Bild kann nicht gelesen werden")
    return img


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:stream_side_data=rotation:stream_tags=rotate:format=duration",
                          "-of", "json", path], capture_output=True, text=True, check=True).stdout
    info = json.loads(out)
    s = info["streams"][0]
    w, h = int(s["width"]), int(s["height"])
    rot = 0
    for sd in s.get("side_data_list", []) or []:
        rot = int(sd.get("rotation", 0) or 0)
    rot = rot or int((s.get("tags") or {}).get("rotate", 0) or 0)
    if abs(rot) % 180 == 90:
        w, h = h, w
    try:
        dur = float(info.get("format", {}).get("duration"))
    except (TypeError, ValueError):
        dur = None
    k = min(1.0, MAX_SIDE / max(w, h))
    return int(w * k) // 2 * 2, int(h * k) // 2 * 2, dur


JOBS = {}
QUEUE = queue.Queue()
LOCK = threading.Lock()


def set_job(jid, **kw):
    with LOCK:
        JOBS[jid].update(kw)


def process(jid):
    job = JOBS[jid]
    d = job["dir"]
    src_img = read_image(os.path.join(d, "photo"))
    src = largest(analyser.get(src_img))
    if src is None:
        raise ValueError("Im Foto wurde kein Gesicht gefunden.")
    ref_emb = None
    if os.path.exists(os.path.join(d, "ref")):
        r = largest(analyser.get(read_image(os.path.join(d, "ref"))))
        if r is not None:
            ref_emb = r.normed_embedding
    vin = os.path.join(d, "video")
    w, h, dur = probe(vin)
    if dur and dur > MAX_SECONDS:
        raise ValueError("Das Video ist zu lang (höchstens 5 Minuten).")
    total = int(dur * FPS) if dur else 0
    set_job(jid, total=total)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", vin, "-vf", f"fps={FPS},scale={w}:{h}",
                            "-f", "rawvideo", "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE)
    vout = os.path.join(d, "result.mp4")
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}",
                            "-r", str(FPS), "-i", "-", "-i", vin, "-map", "0:v", "-map", "1:a?", "-c:v", "libx264",
                            "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k",
                            "-movflags", "+faststart", "-shortest", vout], stdin=subprocess.PIPE)
    size = w * h * 3
    latent = source_latent(src)
    det, rec = analyser.models["detection"], analyser.models["recognition"]
    last_box, n, swapped, patch, since_key = None, 0, 0, None, 0
    t0 = time.time()
    try:
        while True:
            buf = dec.stdout.read(size)
            if len(buf) < size:
                break
            frame = np.frombuffer(buf, np.uint8).reshape(h, w, 3).copy()
            boxes, kpss = det.detect(frame, max_num=0, metric="default")
            faces = [Face(bbox=b[:4], kps=k, det_score=b[4]) for b, k in zip(boxes, kpss)] if len(boxes) else []
            target, fresh = None, False
            if faces:
                if ref_emb is None:
                    target = largest(faces)
                else:
                    # Nur dein Gesicht: verfolgen (gleiche Stelle wie im letzten Bild), regelmäßig per Gesichtserkennung prüfen
                    if last_box is not None and n % VERIFY_EVERY:
                        cand = max(faces, key=lambda f: iou(f.bbox, last_box))
                        if iou(cand.bbox, last_box) > 0.3:
                            target = cand
                    if target is None:
                        for f in faces:
                            rec.get(frame, f)
                        sims = [float(np.dot(f.normed_embedding, ref_emb)) for f in faces]
                        best = int(np.argmax(sims))
                        if sims[best] > 0.22:
                            target, fresh = faces[best], last_box is None or iou(faces[best].bbox, last_box) < 0.3
            if target is not None:
                # Gesicht nur in jedem SWAP_EVERY-ten Bild neu malen; dazwischen das letzte gemalte Gesicht
                # in die neue Kopflage setzen (höchstens ein, zwei Bilder Verzögerung – nicht sichtbar)
                if patch is None or fresh or since_key >= SWAP_EVERY - 1:
                    patch, since_key = make_patch(frame, target.kps, latent, job["enhance"]), 0
                else:
                    since_key += 1
                frame = apply_patch(frame, target.kps, patch)
                last_box, swapped = target.bbox, swapped + 1
            else:
                patch, last_box = None, None
            enc.stdin.write(frame.tobytes())
            n += 1
            if n % 5 == 0:
                el = time.time() - t0
                set_job(jid, frames=n, fps=round(n / el, 2) if el > 0 else 0)
    finally:
        enc.stdin.close()
        enc.wait()
        dec.kill()
    if enc.returncode != 0 or not os.path.exists(vout):
        raise RuntimeError("Video konnte nicht geschrieben werden.")
    if n and swapped == 0:
        raise ValueError("In deinem Video wurde dein Gesicht nicht gefunden.")
    set_job(jid, frames=n, swapped=swapped)


def worker():
    while True:
        jid = QUEUE.get()
        set_job(jid, state="running", started=time.time())
        try:
            process(jid)
            set_job(jid, state="done", finished=time.time())
        except Exception as e:  # noqa: BLE001 – Fehler gehen als Text an die App
            set_job(jid, state="error", error=str(e) or e.__class__.__name__)
        for f in ("photo", "ref", "video"):  # Eingaben sofort löschen
            try:
                os.remove(os.path.join(JOBS[jid]["dir"], f))
            except OSError:
                pass


def janitor():
    while True:
        time.sleep(300)
        now = time.time()
        for jid, j in list(JOBS.items()):
            if now - j["created"] > KEEP_SECONDS:
                shutil.rmtree(j["dir"], ignore_errors=True)
                with LOCK:
                    JOBS.pop(jid, None)


threading.Thread(target=worker, daemon=True).start()
threading.Thread(target=janitor, daemon=True).start()

app = FastAPI(title="FaceReact KI")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.get("/", response_class=HTMLResponse)
def home():
    return ("<meta name=viewport content='width=device-width'><body style='font-family:system-ui;padding:24px'>"
            "<h2>✅ FaceReact KI-Server läuft</h2><p>Diese Adresse in FaceReact eintragen (Schritt 1 → 🤖 KI-Gesicht).</p>")


@app.get("/health")
def health():
    return {"ok": True, "gpu": "CUDAExecutionProvider" in PROVIDERS, "queue": QUEUE.qsize()}


async def save(upload: UploadFile, path: str, limit: int):
    n = 0
    with open(path, "wb") as f:
        while chunk := await upload.read(1 << 20):
            n += len(chunk)
            if n > limit:
                raise HTTPException(413, "Datei zu groß")
            f.write(chunk)


@app.post("/jobs")
async def create_job(photo: UploadFile = File(...), video: UploadFile = File(...), ref: UploadFile | None = File(None),
                     enhance_on: int = Form(1, alias="enhance")):
    jid = uuid.uuid4().hex
    d = os.path.join(WORK, jid)
    os.makedirs(d)
    try:
        await save(photo, os.path.join(d, "photo"), 20 << 20)
        await save(video, os.path.join(d, "video"), 400 << 20)
        if ref is not None:
            await save(ref, os.path.join(d, "ref"), 10 << 20)
    except Exception:
        shutil.rmtree(d, ignore_errors=True)
        raise
    with LOCK:
        JOBS[jid] = {"state": "queued", "dir": d, "created": time.time(), "frames": 0, "total": 0,
                     "enhance": bool(enhance_on)}
    QUEUE.put(jid)
    return {"id": jid}


@app.get("/jobs/{jid}")
def job_status(jid: str):
    j = JOBS.get(jid)
    if not j:
        raise HTTPException(404, "Auftrag unbekannt (Server neu gestartet?)")
    ahead = sum(1 for k, x in JOBS.items() if x["state"] == "queued" and x["created"] < j["created"])
    return {k: v for k, v in j.items() if k != "dir"} | {"ahead": ahead}


@app.get("/jobs/{jid}/result")
def job_result(jid: str):
    j = JOBS.get(jid)
    if not j or j["state"] != "done":
        raise HTTPException(404, "Noch nicht fertig")
    return FileResponse(os.path.join(j["dir"], "result.mp4"), media_type="video/mp4", filename="facereact-ki.mp4")


@app.delete("/jobs/{jid}")
def job_delete(jid: str):
    j = JOBS.pop(jid, None)
    if j:
        shutil.rmtree(j["dir"], ignore_errors=True)
    return {"ok": True}
