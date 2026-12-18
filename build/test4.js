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
    await new Promise(r => setTimeout(r, 700));

    // widocznosc planet o 20h
    const vis = await page.evaluate(() => {
        const t = window.__skytest;
        return window.__planetXY_debug ? 'debug' : undefined;
    });
    // sprawdz przez wewnetrzna funkcje — wylicz alt planet bezposrednio
    const planets = await page.evaluate(() => {
        // replikuj dostep: planetXY nie jest w __skytest — ale moge odczytac z canvas... prosciej: wywolaj planetPositions
        const jd = Date.UTC(2026, 11, 19, 19, 0, 0) / 86400000 + 2440587.5;
        return planetPositions(jd).map(p => ({ pl: p.pl, ra: (p.ra/15).toFixed(2), dec: p.dec.toFixed(1), mag: p.mag.toFixed(1) }));
    });
    console.log('planety 20h:', JSON.stringify(planets));
    await page.screenshot({ path: 'shots/planets-20h.png' });

    // nauka 23h
    await page.evaluate(() => {
        const sl = document.getElementById('hour-slider');
        sl.value = 23;
        sl.dispatchEvent(new Event('input'));
    });
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: 'shots/planets-23h.png' });

    console.log('bledy konsoli:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e); process.exit(1); });
