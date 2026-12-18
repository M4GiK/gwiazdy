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
    await new Promise(r => setTimeout(r, 600));

    /* ==== tryb 1: pelny scenariusz z poprawna punktacja ==== */
    await page.click('[data-mode="rysuj"]');
    await new Promise(r => setTimeout(r, 300));

    async function drawConEdges(cid, count) {
        const edges = await page.evaluate((cid, count) => {
            const t = window.__skytest;
            const con = t.CON_BY_ID[cid];
            const xy = t.starXY();
            const drawn = new Set(t.state.draw.edges.map(e => Math.min(e.a,e.b)+','+Math.max(e.a,e.b)));
            const r = document.getElementById('sky').getBoundingClientRect();
            const out = [];
            for (const [a, b] of con.edges) {
                const k = Math.min(a,b)+','+Math.max(a,b);
                if (drawn.has(k)) continue;
                if (!(xy[a].vis && xy[b].vis)) continue;
                out.push({ ax: xy[a].x+r.left, ay: xy[a].y+r.top, bx: xy[b].x+r.left, by: xy[b].y+r.top });
                if (out.length >= count) break;
            }
            return out;
        }, cid, count);
        for (const e of edges) {
            /* mechanika lancuchowa: odkliknij aktywne zaznaczenie przed nowa para */
            const sel = await page.evaluate(() => {
                const t = window.__skytest;
                const s = t.state.draw.selStar;
                if (s < 0) return null;
                const p = t.starXY()[s];
                const r = document.getElementById('sky').getBoundingClientRect();
                return { x: p.x + r.left, y: p.y + r.top };
            });
            if (sel) {
                await page.mouse.click(sel.x, sel.y);
                await new Promise(r => setTimeout(r, 60));
            }
            await page.mouse.click(e.ax, e.ay);
            await new Promise(r => setTimeout(r, 80));
            await page.mouse.click(e.bx, e.by);
            await new Promise(r => setTimeout(r, 80));
        }
        return edges.length;
    }

    // narysuj 5 krawedzi Kasjopei (cala figura — 4 krawedzie, wiec min(5,4)=4 wystarczy)
    await drawConEdges('Cas', 5);
    await page.evaluate(() => document.getElementById('done-btn').click());
    await new Promise(r => setTimeout(r, 200));
    let st = await page.evaluate(() => ({ phase: window.__skytest.state.draw.phase, score: window.__skytest.state.score }));
    console.log('po narysowaniu Cas i Gotowe:', JSON.stringify(st), '(phase naming, score 0 — bez exploit!)');

    // exploit test: wroc do rysowania i znowu Gotowe
    await page.evaluate(() => document.getElementById('draw-back').click());
    await new Promise(r => setTimeout(r, 150));
    await page.evaluate(() => document.getElementById('done-btn').click());
    await new Promise(r => setTimeout(r, 150));
    st = await page.evaluate(() => ({ phase: window.__skytest.state.draw.phase, score: window.__skytest.state.score }));
    console.log('exploit-check po powtornym Gotowe:', JSON.stringify(st), '(score nadal 0)');

    // poprawna nazwa -> +15
    await page.evaluate(() => { document.getElementById('draw-name-input').value = 'Kasjopeja'; });
    await page.evaluate(() => document.getElementById('draw-name-ok').click());
    await new Promise(r => setTimeout(r, 300));
    st = await page.evaluate(() => ({ score: window.__skytest.state.score, solved: Object.keys(window.__skytest.state.solved) }));
    console.log('po poprawnej nazwie:', JSON.stringify(st), '(score 15, solved Cas)');

    // test mieszanych krawedzi: Ori + Tau
    await drawConEdges('Ori', 2);
    await drawConEdges('Tau', 2);
    await page.evaluate(() => document.getElementById('done-btn').click());
    await new Promise(r => setTimeout(r, 200));
    const msg = await page.evaluate(() => document.getElementById('draw-msg').textContent);
    console.log('mieszane krawedzie — komunikat:', JSON.stringify(msg.slice(0, 60)));
    // wyczysc
    await page.evaluate(() => document.getElementById('clear-btn').click());

    // za malo linii: 2 krawedzie Ori
    await drawConEdges('Ori', 2);
    await page.evaluate(() => document.getElementById('done-btn').click());
    await new Promise(r => setTimeout(r, 200));
    const msg2 = await page.evaluate(() => document.getElementById('draw-msg').textContent);
    console.log('za malo linii — komunikat:', JSON.stringify(msg2.slice(0, 60)));
    await page.evaluate(() => document.getElementById('clear-btn').click());
    await new Promise(r => setTimeout(r, 150));

    /* ==== tryb 3: zly drop na NIEROZWIĄZANY gwiazdozbior ==== */
    await page.click('[data-mode="przeciagnij"]');
    await new Promise(r => setTimeout(r, 300));
    const scoreBefore = await page.evaluate(() => window.__skytest.state.score);
    const dragWrong = await page.evaluate(() => {
        const t = window.__skytest;
        const chips = [...document.querySelectorAll('.chip')];
        const chip = chips.find(c => c.dataset.con === 'Peg' && !c.classList.contains('solved'));
        if (!chip) return null;
        const cr = chip.getBoundingClientRect();
        const xy = t.starXY();
        // cel: nierozwiazany Orion
        const con = t.CON_BY_ID['Ori'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { if (xy[i].vis) { sx += xy[i].x; sy += xy[i].y; n++; } });
        const r = document.getElementById('sky').getBoundingClientRect();
        return { cx: cr.left + cr.width/2, cy: cr.top + cr.height/2, tx: sx/n + r.left, ty: sy/n + r.top };
    });
    if (dragWrong) {
        await page.mouse.move(dragWrong.cx, dragWrong.cy);
        await page.mouse.down();
        await page.mouse.move(dragWrong.tx, dragWrong.ty, { steps: 8 });
        await page.mouse.up();
        await new Promise(r => setTimeout(r, 500));
        const scoreAfter = await page.evaluate(() => window.__skytest.state.score);
        console.log('tryb3 zly drop: score', scoreBefore, '->', scoreAfter, '(oczekiwane -1)');
        const solvedCheck = await page.evaluate(() => Object.keys(window.__skytest.state.solved));
        console.log('tryb3 zly drop: solved =', JSON.stringify(solvedCheck), '(Ori NIE moze byc rozwiazany)');
    }

    /* ==== responsywnosc: maly viewport ==== */
    await page.setViewport({ width: 820, height: 600 });
    await new Promise(r => setTimeout(r, 500));
    await page.screenshot({ path: 'shots/small.png' });
    console.log('maly viewport — zrzut zapisany');

    console.log('bledy konsoli:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e); process.exit(1); });
