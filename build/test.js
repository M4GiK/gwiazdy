const puppeteer = require('puppeteer-core');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: 'new',
        args: ['--window-size=1440,900', '--mute-audio'],
        defaultViewport: { width: 1440, height: 900 },
    });
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

    await page.goto('http://localhost:8931/', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 800));

    console.log('=== bledy konsoli po zaladowaniu:', errors.length ? errors : 'BRAK');

    // test matematyki: Polarna powinna byc na az~0, alt~50
    const polaris = await page.evaluate(() => {
        const t = window.__skytest;
        const idx = t.STARS.findIndex(s => s[4] === 'Polaris');
        const p = t.starXY()[idx];
        return { alt: p.alt, az: p.az };
    });
    console.log('=== Polaris alt (oczekiwane ~50.06):', polaris.alt.toFixed(2), 'az (oczekiwane ~0):', polaris.az.toFixed(2));

    // przelacz na tryb rysowania
    await page.click('[data-mode="rysuj"]');
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: 'shots/mode1.png' });

    // symulacja rysowania pasa oriona: znajdz gwiazdy figury Ori i kliknij kilka
    const orionClick = await page.evaluate(() => {
        const t = window.__skytest;
        const con = t.CON_BY_ID['Ori'];
        const xy = t.starXY();
        // wybierz 3 pierwsze krawedzie oriona i zwroc pozycje ich gwiazd
        const edges = con.edges.slice(0, 3);
        const pts = [];
        edges.forEach(([a, b]) => {
            pts.push({ ax: xy[a].x, ay: xy[a].y, bx: xy[b].x, by: xy[b].y, vis: xy[a].vis && xy[b].vis });
        });
        // pozycja canvas wzgledem strony
        const r = document.getElementById('sky').getBoundingClientRect();
        return { pts, rect: { left: r.left, top: r.top } };
    });
    console.log('=== krawedzie Oriona do klikniecia:', JSON.stringify(orionClick.pts.map(p => ({ vis: p.vis }))));

    for (const e of orionClick.pts) {
        if (!e.vis) continue;
        await page.mouse.click(orionClick.rect.left + e.ax, orionClick.rect.top + e.ay);
        await new Promise(r => setTimeout(r, 120));
        await page.mouse.click(orionClick.rect.left + e.bx, orionClick.rect.top + e.by);
        await new Promise(r => setTimeout(r, 120));
    }
    await new Promise(r => setTimeout(r, 300));

    const drawState = await page.evaluate(() => {
        const t = window.__skytest;
        return { edges: t.state.draw.edges.length, mistakes: t.state.draw.mistakes, score: t.state.score };
    });
    console.log('=== po kliknieciu 3 krawedzi Ori:', JSON.stringify(drawState), '(oczekiwane edges:3, mistakes:0)');

    // klik w puste miejsce + zla krawedz (dwie losowe gwiazdy z roznych konstelacji)
    const wrong = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        // wez gwiazde z Cas i z Ori - na pewno nie sa polaczone
        const cas = t.CON_BY_ID['Cas'].stars[0];
        const ori = t.CON_BY_ID['Ori'].stars[0];
        const r = document.getElementById('sky').getBoundingClientRect();
        return { x1: xy[cas].x + r.left, y1: xy[cas].y + r.top, x2: xy[ori].x + r.left, y2: xy[ori].y + r.top };
    });
    await page.mouse.click(wrong.x1, wrong.y1);
    await new Promise(r => setTimeout(r, 120));
    await page.mouse.click(wrong.x2, wrong.y2);
    await new Promise(r => setTimeout(r, 300));
    const afterWrong = await page.evaluate(() => {
        const t = window.__skytest;
        return { edges: t.state.draw.edges.length, mistakes: t.state.draw.mistakes, score: t.state.score };
    });
    console.log('=== po blednej krawedzi:', JSON.stringify(afterWrong), '(oczekiwane edges:3, mistakes:1, score:-1)');

    // dorysuj brakujace krawedzie az do 5 i kliknij Gotowe
    const moreEdges = await page.evaluate(() => {
        const t = window.__skytest;
        const con = t.CON_BY_ID['Ori'];
        const xy = t.starXY();
        const drawn = new Set(t.state.draw.edges.map(e => Math.min(e.a,e.b) + ',' + Math.max(e.a,e.b)));
        const r = document.getElementById('sky').getBoundingClientRect();
        const out = [];
        for (const [a, b] of con.edges) {
            const k = Math.min(a,b) + ',' + Math.max(a,b);
            if (drawn.has(k)) continue;
            if (!(xy[a].vis && xy[b].vis)) continue;
            out.push({ ax: xy[a].x + r.left, ay: xy[a].y + r.top, bx: xy[b].x + r.left, by: xy[b].y + r.top });
            if (out.length >= 2) break;
        }
        return out;
    });
    for (const e of moreEdges) {
        await page.mouse.click(e.ax, e.ay);
        await new Promise(r => setTimeout(r, 100));
        await page.mouse.click(e.bx, e.by);
        await new Promise(r => setTimeout(r, 100));
    }
    // Gotowe
    await page.evaluate(() => document.getElementById('done-btn').click());
    await new Promise(r => setTimeout(r, 300));
    const phase = await page.evaluate(() => {
        const t = window.__skytest;
        return { phase: t.state.draw.phase, pending: t.state.draw.pendingCon, score: t.state.score };
    });
    console.log('=== po Gotowe:', JSON.stringify(phase), '(oczekiwane phase:naming, pending:Ori, score:9)');

    // wpisz zla nazwe
    await page.evaluate(() => {
        const inp = document.getElementById('draw-name-input');
        inp.value = 'Kasjopeja';
    });
    await page.evaluate(() => document.getElementById('draw-name-ok').click());
    await new Promise(r => setTimeout(r, 200));
    const afterBadName = await page.evaluate(() => window.__skytest.state.score);
    console.log('=== po zlej nazwie score:', afterBadName, '(oczekiwane 7)');

    // wpisz dobra nazwe z literowka
    await page.evaluate(() => {
        const inp = document.getElementById('draw-name-input');
        inp.value = 'orion';
    });
    await page.evaluate(() => document.getElementById('draw-name-ok').click());
    await new Promise(r => setTimeout(r, 400));
    const afterGoodName = await page.evaluate(() => {
        const t = window.__skytest;
        return { score: t.state.score, solved: Object.keys(t.state.solved), phase: t.state.draw.phase };
    });
    console.log('=== po dobrej nazwie:', JSON.stringify(afterGoodName), '(oczekiwane score:12, solved:[Ori], phase:drawing)');
    await page.screenshot({ path: 'shots/mode1-after.png' });

    console.log('=== bledy konsoli podczas testow:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e.message); process.exit(1); });
