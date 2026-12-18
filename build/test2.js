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

    /* ---------- TRYB 2 ---------- */
    await page.click('[data-mode="nazwij"]');
    await new Promise(r => setTimeout(r, 400));
    // kliknij w centrum Kasjopei
    const casPos = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const con = t.CON_BY_ID['Cas'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { sx += xy[i].x; sy += xy[i].y; n++; });
        const r = document.getElementById('sky').getBoundingClientRect();
        return { x: sx / n + r.left, y: sy / n + r.top };
    });
    await page.mouse.click(casPos.x, casPos.y);
    await new Promise(r => setTimeout(r, 300));
    const sel = await page.evaluate(() => window.__skytest.state.selected);
    console.log('tryb2: klikniecie w centrum Cas, selected =', sel, '(oczekiwane Cas)');
    // wpisz nazwe z literowka "Kasiopeja" (powinno przejsc przez alias/fuzzy)
    await page.evaluate(() => { document.getElementById('name-input').value = 'Kasiopeja'; });
    await page.evaluate(() => document.getElementById('name-ok').click());
    await new Promise(r => setTimeout(r, 300));
    const s2 = await page.evaluate(() => ({ score: window.__skytest.state.score, solved: Object.keys(window.__skytest.state.solved) }));
    console.log('tryb2: po wpisaniu "Kasiopeja":', JSON.stringify(s2), '(oczekiwane score:5, solved:[Cas])');

    // kliknij Orion i wpisz zla nazwe
    const oriPos = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const con = t.CON_BY_ID['Ori'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { if (xy[i].vis) { sx += xy[i].x; sy += xy[i].y; n++; } });
        const r = document.getElementById('sky').getBoundingClientRect();
        return { x: sx / n + r.left, y: sy / n + r.top };
    });
    await page.mouse.click(oriPos.x, oriPos.y);
    await new Promise(r => setTimeout(r, 250));
    await page.evaluate(() => { document.getElementById('name-input').value = 'Byk'; });
    await page.evaluate(() => document.getElementById('name-ok').click());
    await new Promise(r => setTimeout(r, 250));
    const s3 = await page.evaluate(() => window.__skytest.state.score);
    console.log('tryb2: po zlej nazwie score:', s3, '(oczekiwane 4)');
    await page.screenshot({ path: 'shots/mode2.png' });

    /* ---------- TRYB 3 ---------- */
    await page.click('[data-mode="przeciagnij"]');
    await new Promise(r => setTimeout(r, 400));
    // znajdz chip Byka i przeciagnij na figure Byka
    const dragInfo = await page.evaluate(() => {
        const t = window.__skytest;
        const chips = [...document.querySelectorAll('.chip')];
        const chip = chips.find(c => c.dataset.con === 'Tau');
        if (!chip) return { err: 'brak chipa Tau' };
        const cr = chip.getBoundingClientRect();
        const xy = t.starXY();
        const con = t.CON_BY_ID['Tau'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { if (xy[i].vis) { sx += xy[i].x; sy += xy[i].y; n++; } });
        const r = document.getElementById('sky').getBoundingClientRect();
        return {
            cx: cr.left + cr.width / 2, cy: cr.top + cr.height / 2,
            tx: sx / n + r.left, ty: sy / n + r.top
        };
    });
    if (!dragInfo.err) {
        await page.mouse.move(dragInfo.cx, dragInfo.cy);
        await page.mouse.down();
        await page.mouse.move((dragInfo.cx + dragInfo.tx) / 2, (dragInfo.cy + dragInfo.ty) / 2, { steps: 5 });
        await page.mouse.move(dragInfo.tx, dragInfo.ty, { steps: 5 });
        await page.mouse.up();
        await new Promise(r => setTimeout(r, 400));
        const s4 = await page.evaluate(() => ({ score: window.__skytest.state.score, solved: Object.keys(window.__skytest.state.solved) }));
        console.log('tryb3: po przeciagieciu Byka:', JSON.stringify(s4), '(oczekiwane Tau w solved, score+3)');
    } else console.log('tryb3 BLAD:', dragInfo.err);

    // przeciagnij Pegaza na Kasejope — zle
    const dragWrong = await page.evaluate(() => {
        const t = window.__skytest;
        const chips = [...document.querySelectorAll('.chip')];
        const chip = chips.find(c => c.dataset.con === 'Peg');
        if (!chip) return null;
        const cr = chip.getBoundingClientRect();
        const xy = t.starXY();
        const con = t.CON_BY_ID['Cas'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { if (xy[i].vis) { sx += xy[i].x; sy += xy[i].y; n++; } });
        const r = document.getElementById('sky').getBoundingClientRect();
        return { cx: cr.left + cr.width / 2, cy: cr.top + cr.height / 2, tx: sx / n + r.left, ty: sy / n + r.top };
    });
    if (dragWrong) {
        await page.mouse.move(dragWrong.cx, dragWrong.cy);
        await page.mouse.down();
        await page.mouse.move(dragWrong.tx, dragWrong.ty, { steps: 8 });
        await page.mouse.up();
        await new Promise(r => setTimeout(r, 500));
        const s5 = await page.evaluate(() => window.__skytest.state.score);
        console.log('tryb3: po zlym przeciagieciu score:', s5, '(oczekiwane o 1 mniej)');
    }
    await page.screenshot({ path: 'shots/mode3.png' });

    /* ---------- TRYB 4 + slider ---------- */
    await page.click('[data-mode="nauka"]');
    await new Promise(r => setTimeout(r, 300));
    // kliknij Perseusza
    const perPos = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const con = t.CON_BY_ID['Per'];
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => { if (xy[i].vis) { sx += xy[i].x; sy += xy[i].y; n++; } });
        const r = document.getElementById('sky').getBoundingClientRect();
        return { x: sx / n + r.left, y: sy / n + r.top };
    });
    await page.mouse.click(perPos.x, perPos.y);
    await new Promise(r => setTimeout(r, 300));
    const nauka = await page.evaluate(() => ({
        sel: window.__skytest.state.selected,
        desc: document.getElementById('con-desc-box').textContent.slice(0, 60)
    }));
    console.log('tryb4: klikniecie Perseusza:', JSON.stringify(nauka));
    // slider na 23:00
    await page.evaluate(() => {
        const sl = document.getElementById('hour-slider');
        sl.value = 23;
        sl.dispatchEvent(new Event('input'));
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: 'shots/mode4-23h.png' });
    console.log('tryb4: zrzut 23h zapisany');

    /* ---------- USTAWIENIA ---------- */
    // zmiana godziny gry na 23 + tier3
    await page.evaluate(() => {
        document.querySelector('details.settings summary').click();
    });
    await new Promise(r => setTimeout(r, 200));
    await page.evaluate(() => {
        document.getElementById('set-hour').value = '23';
        document.getElementById('set-hour').dispatchEvent(new Event('change'));
    });
    await new Promise(r => setTimeout(r, 400));
    const pool1 = await page.evaluate(() => window.__skytest.state.pool);
    console.log('ustawienia: pula po zmianie godziny na 23:', JSON.stringify(pool1));
    console.log('  score po zmianie ustawien (powinien sie zresetowac):', await page.evaluate(() => window.__skytest.state.score));

    console.log('bledy konsoli:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e); process.exit(1); });
