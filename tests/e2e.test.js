// End-to-End-Test: Foto → Video → Studio (3 Layouts) → Aufnahme → Export.
// Vorbereitung siehe README (Abschnitt Tests). Aufruf: node tests/e2e.test.js <Ordner mit cam.y4m, mic.wav, photo.jpg, clip.webm>
// Die App muss unter http://localhost:8765 laufen: python3 -m http.server 8765
const { chromium, devices } = require('playwright');
const fs = require('fs');
const S = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: [
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${S}/cam.y4m`, `--use-file-for-fake-audio-capture=${S}/mic.wav`,
    '--autoplay-policy=no-user-gesture-required' ] });
  const c = await b.newContext({ ...devices['iPhone 13'], permissions: ['camera', 'microphone'] });
  const p = await c.newPage(); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/index.html');
  await p.setInputFiles('#photoInput', `${S}/photo.jpg`);
  await p.waitForSelector('#photoStatus.ok, #photoStatus.err', { timeout: 60000 });
  console.log('Foto:', await p.textContent('#photoStatus'));
  await p.check('#consent');
  await p.screenshot({ path: `${S}/s1.png` });
  await p.click('#photoNext');
  await p.setInputFiles('#videoInput', `${S}/clip.webm`);
  await p.waitForSelector('#videoNext:not([disabled])', { timeout: 20000 });
  console.log('Video:', await p.textContent('#videoStatus'));
  await p.click('#videoNext');
  await p.waitForFunction(() => window.FR.faceSeen === true, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.waitForTimeout(1500);
  for (const l of ['cut', 'split', 'bubble', 'head']) {
    await p.click(`.chip[data-l="${l}"]`); await p.waitForTimeout(800);
    await p.locator('#stage').screenshot({ path: `${S}/l-${l}.png` });
  }
  await p.click('.chip[data-l="split"]');
  await p.click('#recBtn');
  await p.waitForSelector('#s-result:not(.hidden)', { timeout: 30000 });
  const r = await p.evaluate(() => window.FR.result);
  console.log('Ergebnis:', JSON.stringify(r));
  const b64 = await p.evaluate(async () => { const buf = await (await fetch(document.getElementById('resultVideo').src)).arrayBuffer();
    let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); });
  fs.writeFileSync(`${S}/out.${r.name.split('.').pop()}`, Buffer.from(b64, 'base64'));
  await p.screenshot({ path: `${S}/s4.png` });
  console.log('Fehler:', errs);
  await b.close();
})();
