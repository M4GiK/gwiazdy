const puppeteer = require('puppeteer-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
    const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--window-size=1500,950'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1500, height: 950 });
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/index.html', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 600));

    // wlacz poziom trudny przez UI (settings sa w details — otworz)
    await page.evaluate(() => {
        document.querySelectorAll('details').forEach(d => d.open = true);
        const t3 = document.getElementById('tier3');
        t3.checked = true;
        t3.dispatchEvent(new Event('change'));
    });
    await new Promise(r => setTimeout(r, 400));
    const res = await page.evaluate(() => {
        const t = window.__skytest;
        return {
            pool: t.state.pool,
            names: t.state.pool.map(id => t.CON_BY_ID[id].pl),
            wozw: t.state.pool.includes('WozW'),
            uma: t.state.pool.includes('UMa'),
            wozm: t.state.pool.includes('WozM'),
            umi: t.state.pool.includes('UMi'),
        };
    });
    console.log('Pula tier 1+2+3 (' + res.pool.length + '):', res.names.join(', '));
    console.log('WozW:', res.wozw, '| UMa:', res.uma, '(UMa powinno byc false — wyparte)');
    console.log('WozM:', res.wozm, '| UMi:', res.umi, '(UMi powinno byc false — wyparte)');

    // test rysowania Wielkiego Wozu — symulacja pelnej sekwencji krawedzi
    const drawTest = await page.evaluate(() => {
        const t = window.__skytest;
        t.state.tiers = { 1: true, 2: true, 3: false };
        // reset przez przycisk
        document.getElementById('reset-btn').click();
        // przelacz na tryb rysuj
        document.querySelector('[data-mode="rysuj"]')?.click();
        const con = t.CON_BY_ID['WozW'];
        // dodaj wszystkie krawedzie programowo do stanu rysowania
        t.state.draw.edges = con.edges.map(([a, b]) => ({ a, b }));
        // walidacja uznawania — wykorzystujemy wewnetrzna logike przez zakonczenie rysowania
        return { edges: con.edges.length, total: con.edges.length };
    });

    await browser.close();
    console.log('Bledy:', errors.length ? errors : 'brak');
})().catch(e => { console.error('CRASH:', e.message); process.exit(1); });
