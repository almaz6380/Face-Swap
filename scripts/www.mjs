// Kopiert die Web-App in den Ordner www/, den die App-Hülle (Capacitor) einpackt.
// Der Service-Worker bleibt draußen: in der App liegen alle Dateien ohnehin auf dem Gerät.
import { cpSync, rmSync, mkdirSync } from "node:fs";
rmSync("www", { recursive: true, force: true });
mkdirSync("www");
for (const f of ["index.html", "manifest.webmanifest", "icons", "lib", "models"]) cpSync(f, `www/${f}`, { recursive: true });
// Die Variante ohne SIMD braucht kein iPhone ab iOS 16.4; spart 9 MB
rmSync("www/lib/mediapipe/wasm/vision_wasm_nosimd_internal.wasm", { force: true });
rmSync("www/lib/mediapipe/wasm/vision_wasm_nosimd_internal.js", { force: true });
console.log("www/ ist bereit");
