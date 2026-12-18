const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--window-size=1500,950'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1500, height: 950 });
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/index.html', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 800));

    const res = await page.evaluate(() => {
        const t = window.__skytest;
        const out = {};
        out.pool = t.state.pool;
        out.poolNames = t.state.pool.map(id => t.CON_BY_ID[id].pl);
        out.hasWozW = t.state.pool.includes('WozW');
        out.hasWozM = t.state.pool.includes('WozM');
        out.hasUMa = t.state.pool.includes('UMa');
        out.hasUMi = t.state.pool.includes('UMi');
        // liczba podpisanych gwiazd widocznych
        let labeled = 0;
        t.STARS.forEach((s, i) => { if (s[4]) labeled++; });
        out.namedStarsTotal = labeled;
        return out;
    });
    console.log('Pula (domyslne tiery 1+2):', res.poolNames.join(', '));
    console.log('WozW w puli:', res.hasWozW, '| WozM:', res.hasWozM, '| UMa:', res.hasUMa, '(powinno byc false — tier 3)');
    console.log('UMi w puli:', res.hasUMi, '(tier 3, false ok)');

    // test wszystkich tierow — asteryzm musi wypchnac rodzica
    const full = await page.evaluate(() => {
        const t = window.__skytest;
        t.state.tiers = { 1: true, 2: true, 3: true };
        document.getElementById('tier3') || true;
        // wymus recompute jak applySettings
        t.state.hourGame = 20;
        // bezposrednio:
        const evt = new Event('change');
        return (async () => {
            // recznie: computePool nie jest eksportowane — uzyj reset przez UI nie ma tu; zamiast tego test logiczny ponizej
            return null;
        })();
    });

    await page.screenshot({ path: 'shots/t6-nauka.png' });
    console.log('Bledy konsoli:', errors.length ? errors : 'brak');
    await browser.close();
})().catch(e => { console.error('TEST CRASH:', e.message); process.exit(1); });
