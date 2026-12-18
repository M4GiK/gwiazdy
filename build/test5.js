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

    // wlacz tier 3
    await page.evaluate(() => {
        document.querySelector('details.settings summary').click();
    });
    await new Promise(r => setTimeout(r, 200));
    await page.evaluate(() => {
        document.getElementById('tier3').checked = true;
        document.getElementById('tier3').dispatchEvent(new Event('change'));
    });
    await new Promise(r => setTimeout(r, 400));
    const pool20 = await page.evaluate(() => window.__skytest.state.pool);
    console.log('pula 20h z tier3:', JSON.stringify(pool20), '(', pool20.length, 'gwiazdozbiorow)');

    // nauka + zrzut z tier3
    await page.click('[data-mode="nauka"]');
    await new Promise(r => setTimeout(r, 400));
    await page.screenshot({ path: 'shots/tier3-nauka.png' });

    // sprawdz pool o 17h i 23h
    for (const h of [17, 23]) {
        await page.evaluate((h) => {
            document.getElementById('set-hour').value = String(h);
            document.getElementById('set-hour').dispatchEvent(new Event('change'));
        }, h);
        await new Promise(r => setTimeout(r, 300));
        const pool = await page.evaluate(() => window.__skytest.state.pool);
        console.log('pula ' + h + 'h z tier3:', JSON.stringify(pool));
    }
    // przywroc 20h
    await page.evaluate(() => {
        document.getElementById('set-hour').value = '20';
        document.getElementById('set-hour').dispatchEvent(new Event('change'));
    });

    console.log('bledy konsoli:', errors.length ? errors : 'BRAK');
    await browser.close();
})().catch(e => { console.error('TEST FAIL:', e); process.exit(1); });
