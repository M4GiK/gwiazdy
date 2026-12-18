const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: 'new',
        args: ['--window-size=1440,900', '--mute-audio'],
        defaultViewport: { width: 1440, height: 900 },
    });
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/', { waitUntil: 'networkidle0' });
    await wait(800);

    await page.click('[data-mode="rysuj"]');
    await wait(400);

    // naturalna sciezka: Alkaid -> Mizar -> Alioth -> Megrez -> Phecda -> Merak -> Dubhe -> Megrez
    const seq = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const r = document.getElementById('sky').getBoundingClientRect();
        const idx = {};
        t.STARS.forEach((s, i) => { if (s[4]) idx[s[4]] = i; });
        const names = ['Alkaid', 'Mizar', 'Alioth', 'Megrez', 'Phecda', 'Merak', 'Dubhe', 'Megrez'];
        return names.map(n => {
            const p = xy[idx[n]];
            return { n, x: r.left + p.x, y: r.top + p.y, vis: p.vis };
        });
    });
    console.log('Widocznosc gwiazd sciezki:', seq.every(p => p.vis) ? 'wszystkie widoczne' : JSON.stringify(seq.filter(p => !p.vis)));

    for (const p of seq) {
        await page.mouse.click(p.x, p.y);
        await wait(120);
    }
    await wait(300);

    const drawState = await page.evaluate(() => {
        const t = window.__skytest;
        return { edges: t.state.draw.edges.length, mistakes: t.state.draw.mistakes };
    });
    console.log('Po narysowaniu sciezki: krawedzi =', drawState.edges, '(oczekiwane 7) | bledy =', drawState.mistakes, '(oczekiwane 0)');

    // zakoncz rysowanie
    await page.evaluate(() => document.getElementById('done-btn')?.click());
    await wait(400);
    const phase = await page.evaluate(() => {
        const t = window.__skytest;
        return { phase: t.state.draw.phase, pending: t.state.draw.pendingCon, score: t.state.score };
    });
    console.log('Faza:', phase.phase, '| rozpoznano:', phase.pending, '(oczekiwane WozW) | punkty przed nazwa:', phase.score, '(oczekiwane 0)');

    // wpisz nazwe z literowka
    await page.evaluate(() => {
        const inp = document.getElementById('draw-name-input');
        if (inp) { inp.value = 'wielki wuz'; }
        document.getElementById('draw-name-ok')?.click();
    });
    await wait(400);
    const after = await page.evaluate(() => {
        const t = window.__skytest;
        return { solved: !!t.state.solved['WozW'], score: t.state.score };
    });
    console.log('Po "wielki wuz": solved =', after.solved, '| punkty =', after.score, '(oczekiwane 15 — literowka tolerowana)');

    // zrzuty z podpisami gwiazd
    await page.click('[data-mode="nauka"]');
    await wait(500);
    await page.screenshot({ path: 'shots/t8-nauka-labels.png' });
    await page.click('[data-mode="rysuj"]');
    await wait(500);
    await page.screenshot({ path: 'shots/t8-rysuj.png' });

    console.log('Bledy:', errors.length ? errors : 'brak');
    await browser.close();
})().catch(e => { console.error('CRASH:', e.message); process.exit(1); });
