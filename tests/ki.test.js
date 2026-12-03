// KI-Gesicht Ende-zu-Ende: braucht den KI-Server lokal auf Port 7860 (ki/app.py) und ein Testfoto.
// Aufruf: node tests/ki.test.js <Fixture-Ordner mit cam.y4m, mic.wav, clip.webm> <Ordner mit src.jpg>
const { chromium, devices } = require('playwright');
const [S, T] = process.argv.slice(2);
const ok = (c, m) => console.log((c ? 'OK   ' : 'FEHL ') + m);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${S}/cam.y4m`, `--use-file-for-fake-audio-capture=${S}/mic.wav`, '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], permissions: ['camera', 'microphone'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html?ki=http://localhost:7860');
  ok(await p.evaluate(() => window.FR.mode) === 'ki', 'Link mit ?ki= wählt Modus KI-Gesicht');
  ok(await p.inputValue('#kiUrl') === 'http://localhost:7860', 'Server-Adresse übernommen');
  ok(!(await p.isVisible('#head3d')), '3D-Optionen im KI-Modus ausgeblendet');
  await p.setInputFiles('#photoInput', `${T}/src.jpg`);
  await p.waitForSelector('#photoStatus.ok', { timeout: 60000 });
  ok(await p.evaluate(() => window.FR.mode) === 'ki', 'Foto wählen bleibt im KI-Modus');
  ok(await p.isDisabled('#photoNext'), 'Weiter gesperrt ohne Einwilligung');
  await p.check('#consent'); await p.click('#photoNext');
  await p.setInputFiles('#videoInput', `${S}/clip.webm`); await p.waitForSelector('#videoNext:not([disabled])'); await p.click('#videoNext');
  await p.waitForTimeout(5000);
  ok(await p.isVisible('#kiLive'), 'Studio: Hinweis „KI tauscht nach der Aufnahme“');
  await p.click('#recBtn');
  await p.waitForSelector('#s-result:not(.hidden)', { timeout: 60000 });
  ok(await p.isVisible('#kiBox'), 'Ergebnis: KI-Kasten erscheint, Tausch startet automatisch');
  ok(await p.evaluate(() => !!window.FR.result), 'Original-Aufnahme vorhanden');
  let last = '';
  for (let i = 0; i < 120 && !(await p.evaluate(() => window.FR.kiDone)); i++) {
    const t = await p.textContent('#kiTitle') + ' | ' + await p.textContent('#kiText');
    if (t !== last) { console.log('   ', t.slice(0, 140)); last = t; }
    if (/nicht geklappt/.test(t)) break;
    await p.waitForTimeout(2000);
  }
  ok(await p.evaluate(() => window.FR.kiDone), 'KI-Video fertig und geladen');
  const name = await p.getAttribute('#saveBtn', 'download'); ok(/-ki\.mp4$/.test(name), 'Speichern-Name: ' + name);
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const v = document.getElementById('resultVideo'); v.currentTime = 1.5; });
  await p.waitForTimeout(1200);
  await p.locator('#resultVideo').screenshot({ path: `${T}/ki-result.png` });
  ok(errs.length === 0, 'Keine Seitenfehler ' + JSON.stringify(errs));
  await b.close();
})();
