const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    const browser = await puppeteer.launch({
        executablePath: CHROME, headless: 'new',
        args: ['--mute-audio'], defaultViewport: { width: 1440, height: 900 },
    });
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/', { waitUntil: 'networkidle0' });
    await wait(700);
    await page.click('[data-mode="nauka"]');
    await wait(500);
    await page.screenshot({ path: 'shots/final-nauka.png' });
    console.log('bledy konsoli (z favicona powinno byc 0):', errors.length ? errors : 'BRAK');

    // druk — sprawdz blad 404
    const e2 = [];
    const page2 = await browser.newPage();
    page2.on('console', m => { if (m.type() === 'error') e2.push(m.text()); });
    page2.on('pageerror', e => e2.push(e.message));
    await page2.goto('http://localhost:8931/druk.html', { waitUntil: 'networkidle0' });
    await wait(700);
    console.log('bledy druk.html:', e2.length ? e2 : 'BRAK');
    await browser.close();
})().catch(e => { console.error('CRASH:', e.message); process.exit(1); });
