const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME,
        headless: 'new',
        defaultViewport: { width: 900, height: 1273 },  // ~A4 proporcje
    });
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/druk.html', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 900));

    // screenshot kazdej karty osobno (screen media — widok zbliżony do print)
    const sheets = await page.$$('.sheet');
    console.log('liczba kart:', sheets.length);
    for (let i = 0; i < sheets.length; i++) {
        await sheets[i].screenshot({ path: `shots/sheet${i + 1}.png` });
    }

    // print-emulated full check: czy canvas nie jest pusty
    const canvasStats = await page.evaluate(() => {
        const c = document.getElementById('canvas-blank');
        const ctx = c.getContext('2d');
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let dark = 0;
        for (let i = 0; i < d.length; i += 400) if (d[i] < 100) dark++;
        return { darkSamples: dark };
    });
    console.log('canvas-blank ciemne probki (dowod ze cos narysowano):', canvasStats.darkSamples);

    // numeracja spojna?
    const check = await page.evaluate(() => {
        const nums = [...document.querySelectorAll('#num-table .n')].map(e => e.textContent);
        const keys = [...document.querySelectorAll('#key-table .n')].map(e => e.textContent);
        const match = document.querySelectorAll('#match-table .match-cell').length;
        return { numsCount: nums.length, keysCount: keys.length, matchCells: match };
    });
    console.log('spojnosc numeracji:', JSON.stringify(check));

    console.log('bledy konsoli:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e); process.exit(1); });
