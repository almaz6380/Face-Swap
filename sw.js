// FaceReact Service-Worker: macht die App installierbar und offline-fähig
// und nimmt geteilte Videos/Fotos entgegen (Android „Teilen an FaceReact“).
const VERSION = "facereact-v11";
const SHARED = "facereact-shared";

const SHELL = [
  "./", "./index.html", "./manifest.webmanifest", "./models/face_landmarker.task", "./models/selfie_segmenter.tflite", "./lib/three.module.min.js",
  "./lib/mediapipe/vision_bundle.mjs", "./lib/mediapipe/wasm/vision_wasm_internal.js", "./lib/mediapipe/wasm/vision_wasm_internal.wasm",
  "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png",
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== VERSION && key !== SHARED && key !== "facereact-user") await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);

  if (req.method === "POST" && url.pathname.endsWith("/share-target")) {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== "GET") return;

  // Seite selbst: erst Netz (damit Updates ankommen), sonst gespeicherte Version
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(VERSION);
        cache.put("./index.html", res.clone());
        return res;
      } catch {
        return (await caches.match("./index.html")) || Response.error();
      }
    })());
    return;
  }

  // Eigene Dateien und MediaPipe-Bibliothek: erst Speicher, sonst Netz (und dann speichern)
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") {
        const cache = await caches.open(VERSION);
        cache.put(req, res.clone());
      }
      return res;
    })());
  }
});

async function receiveShare(req) {
  try {
    const form = await req.formData();
    const file = form.getAll("media").find(f => f && typeof f !== "string");
    if (file) {
      const cache = await caches.open(SHARED);
      await cache.put("./shared-media", new Response(file, {
        headers: { "content-type": file.type || "application/octet-stream", "x-name": encodeURIComponent(file.name || "geteilt") },
      }));
    }
  } catch (e) { /* ohne Datei einfach die App öffnen */ }
  return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
}
