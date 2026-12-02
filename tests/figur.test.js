// Prüft die 3D-Figuren: Vorschau in Schritt 1, alle Figuren im Studio (3 Layouts), Aufnahme und Export.
// Aufruf: node tests/figur.test.js <Ordner mit cam.y4m, mic.wav, clip.webm> (Vorbereitung siehe README, Abschnitt Tests)
// Die App muss unter http://localhost:8765 laufen: python3 -m http.server 8765
const { chromium, devices } = require('playwright');
const S = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: [
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${S}/cam.y4m`, `--use-file-for-fake-audio-capture=${S}/mic.wav`,
    '--autoplay-policy=no-user-gesture-required' ] });
  const c = await b.newContext({ ...devices['iPhone 13'], permissions: ['camera', 'microphone'] });
  const p = await c.newPage(); const errs = []; let failed = 0;
  const check = (ok, msg) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`); if (!ok) failed++; };
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('INFO:')) errs.push(m.text()); });
  await p.goto('http://localhost:8765/index.html');
  await p.waitForSelector('#figStatus.ok, #figStatus.err', { timeout: 30000 });
  check((await p.getAttribute('#figStatus', 'class')).includes('ok'), 'Figur geladen, 3D-Figur ist Standard');
  check(await p.isEnabled('#photoNext'), '„Weiter“ ohne Foto und ohne Einwilligung möglich');
  // Vorschau zeigt wirklich etwas (nicht nur leere Fläche)
  const filled = () => p.evaluate(() => { const c = document.getElementById('figPreview'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n / (c.width * c.height); });
  for (const f of ['robo', 'alien', 'kater']) {
    await p.click(`#figs .chip[data-f="${f}"]`); await p.waitForTimeout(600);
    const part = await filled();
    check(part > 0.25 && part < 0.9, `Vorschau ${f}: ${Math.round(part * 100)} % der Fläche gefüllt`);
    await p.screenshot({ path: `${S}/fig-vorschau-${f}.png` });
  }
  // Eigene Figur: jede Baukasten-Option einmal durchschalten, Farbe ändern, Zufall, Speicherung
  await p.click('#figs .chip[data-f="eigen"]');
  check(await p.isVisible('#figEditor'), 'Baukasten erscheint bei „Eigene“');
  const opts = await p.$$eval('#figEditor .chip', els => els.map(e => [e.dataset.k, e.dataset.v]));
  let bad = [];
  for (const [k, v] of opts) {
    await p.click(`#figEditor .chip[data-k="${k}"][data-v="${v}"]`); await p.waitForTimeout(120);
    const part = await filled(); if (!(part > 0.2 && part < 0.9)) bad.push(`${k}=${v}: ${Math.round(part * 100)} %`);
  }
  check(opts.length === 20 && bad.length === 0, `Alle ${opts.length} Baukasten-Optionen ergeben eine sichtbare Figur${bad.length ? ' – auffällig: ' + bad.join(', ') : ''}`);
  await p.click('#figRandom'); await p.waitForTimeout(300);
  await p.screenshot({ path: `${S}/fig-eigen-zufall.png`, fullPage: true });
  for (const [k, v] of [['head', 'ei'], ['eyes', 'rund'], ['ears', 'elf'], ['nose', 'knopf'], ['extra', 'haare']]) await p.click(`#figEditor .chip[data-k="${k}"][data-v="${v}"]`);
  await p.fill('#figEditor input[data-k="skin"]', '#8fd3ff'); await p.fill('#figEditor input[data-k="accent"]', '#7a3cff'); await p.fill('#figEditor input[data-k="eyeColor"]', '#22aa55');
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${S}/fig-eigen.png`, fullPage: true });
  await p.reload(); await p.waitForSelector('#figStatus.ok');
  const kept = await p.evaluate(() => [window.FR.fig, window.FR.custom.head, window.FR.custom.ears, window.FR.custom.skin].join(','));
  check(kept === 'eigen,ei,elf,#8fd3ff', `Eigene Figur bleibt nach Neuladen erhalten (${kept})`);
  await p.click('#photoNext');
  await p.setInputFiles('#videoInput', `${S}/clip.webm`);
  await p.waitForSelector('#videoNext:not([disabled])', { timeout: 20000 });
  await p.click('#videoNext');
  await p.waitForFunction(() => window.FR.faceSeen === true && window.FR.mat, null, { timeout: 60000 });
  check(await p.evaluate(() => Object.keys(window.FR.bs).length >= 50), 'Mimik-Werte kommen an');
  check(await p.isHidden('#labelOnWrap'), '„Face-Swap“-Hinweis ist bei der 3D-Figur ausgeblendet');
  await p.waitForTimeout(1200);
  await p.waitForTimeout(1500); // Freistellen braucht einen Moment zum Laden
  for (const l of ['cut', 'split', 'bubble', 'head']) {
    await p.click(`.chip[data-l="${l}"]`); await p.waitForTimeout(700);
    await p.locator('#stage').screenshot({ path: `${S}/fig-${l}.png` });
  }
  // Freigestellt: Hintergrund wird durchsichtig, Person sitzt auf dem Video
  await p.click('.chip[data-l="cut"]'); await p.waitForTimeout(800);
  check(await p.evaluate(() => !!document.getElementById('cutSize') && !document.getElementById('cutSize').classList.contains('hidden')), 'Größenregler bei „Freigestellt“ sichtbar');
  await p.click('#recBtn');
  await p.waitForSelector('#pauseBtn:not(.hidden)', { timeout: 10000 });
  await p.waitForTimeout(800);
  await p.click('#pauseBtn'); await p.waitForTimeout(400);
  const t1 = await p.evaluate(() => document.querySelector('video:not(#cam):not(#videoPreview):not(#resultVideo)').currentTime);
  check(await p.isVisible('#pauseHint'), 'Pause: Hinweis „Video pausiert“ erscheint');
  await p.waitForTimeout(1200);
  const t2 = await p.evaluate(() => document.querySelector('video:not(#cam):not(#videoPreview):not(#resultVideo)').currentTime);
  check(Math.abs(t2 - t1) < 0.05 && await p.isVisible('#recBadge'), `Pause: Video steht (${t1.toFixed(2)} s), Aufnahme läuft weiter`);
  await p.locator('#stage').screenshot({ path: `${S}/fig-pause.png` });
  await p.click('#pauseBtn');
  // Ganze Aufnahme pausieren: Recorder pausiert, Video steht, Zeit läuft nicht weiter
  await p.waitForTimeout(300);
  await p.click('#holdBtn'); await p.waitForTimeout(300);
  const h1 = await p.evaluate(() => [document.querySelector('video:not(#cam):not(#videoPreview):not(#resultVideo)').currentTime, document.getElementById('recBadge').textContent]);
  await p.waitForTimeout(1500);
  const h2 = await p.evaluate(() => document.querySelector('video:not(#cam):not(#videoPreview):not(#resultVideo)').currentTime);
  check(h1[1] === 'Pause' && Math.abs(h2 - h1[0]) < 0.05 && await p.isDisabled('#pauseBtn'), `Ganze Aufnahme pausiert: Video steht bei ${h1[0].toFixed(2)} s, Anzeige „${h1[1]}“`);
  await p.screenshot({ path: `${S}/fig-hold.png` });
  await p.click('#holdBtn'); await p.waitForTimeout(700);
  const h3 = await p.evaluate(() => document.querySelector('video:not(#cam):not(#videoPreview):not(#resultVideo)').currentTime);
  check(h3 > h2 + 0.2, `Fortsetzen: Video läuft weiter (${h3.toFixed(2)} s)`);
  await p.waitForSelector('#s-result:not(.hidden)', { timeout: 30000 });
  const r = await p.evaluate(() => window.FR.result);
  check(r && r.size > 100000, `Video exportiert: ${JSON.stringify(r)}`);
  // Zurück zum Foto-Modus wechseln funktioniert und sperrt „Weiter“ bis Foto + Einwilligung da sind
  await p.reload();
  await p.waitForSelector('#figStatus.ok');
  await p.click('#modes .chip[data-m="photo"]');
  check(await p.isVisible('#photoPick') && await p.isDisabled('#photoNext'), 'Foto-Modus wählbar, „Weiter“ gesperrt ohne Foto');
  check(errs.length === 0, `Keine Konsolenfehler${errs.length ? ': ' + errs.join(' | ') : ''}`);
  await b.close();
  process.exit(failed ? 1 : 0);
})();
