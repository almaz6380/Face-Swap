// Prüft die Web-App-Funktionen: installierbar, offline-fähig, letztes Foto, „Teilen an FaceReact“.
// Aufruf: node tests/pwa.test.js <Ordner mit photo.jpg und clip.webm>
// Die App muss unter http://localhost:8765 laufen: python3 -m http.server 8765
"use strict";
const { chromium, devices } = require("playwright");
const S = process.argv[2];
const URL = "http://localhost:8765/";

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  let failed = 0;
  const check = (ok, msg) => { console.log(`${ok ? "OK  " : "FAIL"} ${msg}`); if (!ok) failed++; };

  // 1) Erster Start online: Service-Worker aktiv, Manifest gültig, Chrome hält die App für installierbar
  await page.goto(URL);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // jetzt steuert der Service-Worker die Seite
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), "Service-Worker steuert die Seite");
  const cdp = await ctx.newCDPSession(page);
  const inst = await cdp.send("Page.getInstallabilityErrors");
  check(inst.installabilityErrors.length === 0, `Installierbar laut Chrome${inst.installabilityErrors.length ? ": " + JSON.stringify(inst.installabilityErrors) : ""}`);
  const man = await cdp.send("Page.getAppManifest");
  check(!!man.data && (man.errors || []).length === 0, `Manifest ohne Fehler (${man.url})`);

  // Foto einmal online erkennen ⇒ Modell + Bibliothek landen im Speicher
  await page.setInputFiles("#photoInput", `${S}/photo.jpg`);
  await page.waitForSelector("#photoStatus.ok, #photoStatus.err", { timeout: 60000 });
  check((await page.getAttribute("#photoStatus", "class")).includes("ok"), "Online: Gesicht erkannt");
  await page.check("#consent");
  await page.click("#photoNext"); // merkt sich das Foto
  await page.waitForTimeout(500);

  // 2) Offline: App startet, Gesichtserkennung läuft weiter, letztes Foto ist da
  await ctx.setOffline(true);
  await page.goto(URL);
  check(await page.isVisible("#s-photo"), "Offline: App startet");
  await page.waitForSelector("#lastPhotoRow:not(.hidden)", { timeout: 5000 }).catch(() => {});
  check(await page.isVisible("#lastPhotoRow"), "„Letztes Foto verwenden“ wird angeboten");
  await page.click("#lastPhotoBtn");
  await page.waitForSelector("#photoStatus.ok, #photoStatus.err", { timeout: 60000 });
  check((await page.getAttribute("#photoStatus", "class")).includes("ok"), "Offline: Gesicht im gemerkten Foto erkannt");

  // 3) „Teilen an FaceReact“: Formular-POST an /share-target wie beim Android-Teilen-Menü (offline!)
  await page.evaluate(() => {
    const f = document.createElement("form");
    f.method = "POST"; f.enctype = "multipart/form-data"; f.action = "./share-target"; f.id = "shareForm";
    const i = document.createElement("input"); i.type = "file"; i.name = "media"; f.appendChild(i);
    document.body.appendChild(f);
  });
  await page.setInputFiles("#shareForm input", `${S}/clip.webm`);
  await Promise.all([page.waitForNavigation(), page.evaluate(() => document.getElementById("shareForm").submit())]);
  await page.waitForSelector("#sharedBanner:not(.hidden)", { timeout: 10000 }).catch(() => {});
  check(await page.isVisible("#sharedBanner"), `Geteiltes Video übernommen: ${(await page.textContent("#sharedBanner")).trim().slice(0, 40)}…`);
  await page.waitForFunction(() => window.FR.video && window.FR.video.videoWidth > 0, null, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(() => !!(window.FR.video && window.FR.video.videoWidth)), "Geteiltes Video ist geladen");
  check(page.url() === URL, `Adresse wieder sauber (${page.url()})`);

  // Mit gemerktem Foto geht es jetzt direkt ins Studio
  await page.click("#lastPhotoBtn");
  await page.waitForSelector("#photoStatus.ok", { timeout: 60000 });
  await page.click("#photoNext");
  check(await page.isVisible("#s-studio"), "Foto + geteiltes Video ⇒ direkt ins Studio");

  await page.screenshot({ path: `${S}/pwa-studio.png` });
  check(errors.length === 0, `Keine Seitenfehler${errors.length ? ": " + errors.join("; ") : ""}`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
