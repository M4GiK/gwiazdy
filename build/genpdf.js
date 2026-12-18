const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
    const page = await browser.newPage();
    await page.goto('http://localhost:8931/druk.html', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 900));
    await page.pdf({
        path: '../gwiazdozbiory-karty.pdf',
        format: 'A4',
        printBackground: true,
        margin: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    await browser.close();
    console.log('PDF wygenerowany');
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
