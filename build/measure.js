const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', defaultViewport: { width: 900, height: 1300 } });
    const page = await browser.newPage();
    await page.goto('http://localhost:8931/druk.html', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 700));
    const m = await page.evaluate(() => {
        const mm = px => (px * 25.4 / 96).toFixed(1);
        return [...document.querySelectorAll('.sheet')].map((s, i) => {
            const canvas = s.querySelector('canvas');
            const cr = canvas.getBoundingClientRect();
            const sr = s.getBoundingClientRect();
            // wydrukowana szerokosc strony przy A4: 210-16=194mm -> skala wzgledem ekranu zalezy od viewportu
            // mierzymy w px i przeliczamy przy zalozeniu ze canvas docelowo ma 176mm
            const scale = 176 / cr.width;
            return {
                sheet: i + 1,
                canvasWidthPx: cr.width.toFixed(0),
                sheetHeightMmAtPrint: (sr.height * scale).toFixed(1),
            };
        });
    });
    console.log(JSON.stringify(m, null, 1));
    await browser.close();
})();
