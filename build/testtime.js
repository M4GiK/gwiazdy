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
    page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
    await page.goto('http://localhost:8931/', { waitUntil: 'networkidle0' });
    await wait(700);

    // tryb rysuj — kontrolka widoczna?
    await page.click('[data-mode="rysuj"]');
    await wait(300);

    const before = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const polaris = t.STARS.findIndex(s => s[4] === 'Polaris');
        const ori = t.CON_BY_ID['Ori'].stars[5];
        return {
            hour: t.state.hourView,
            chipVisible: !!document.getElementById('time-chip'),
            chipVal: document.getElementById('time-chip-val').textContent,
            oriY: xy[ori].y, oriX: xy[ori].x,
            resetHidden: document.getElementById('time-reset').classList.contains('hidden'),
        };
    });
    console.log('start: godzina =', before.hour, '| chip =', before.chipVal, '| reset ukryty =', before.resetHidden, '(oczekiwane true)');

    // sztucznie nadaj punkty, by sprawdzic ze przesuwanie ich nie resetuje
    await page.evaluate(() => { window.__skytest.state.score = 42; });

    // kliknij + dwukrotnie (20 -> 22)
    await page.click('#time-plus');
    await wait(150);
    await page.click('#time-plus');
    await wait(300);

    const after = await page.evaluate(() => {
        const t = window.__skytest;
        const xy = t.starXY();
        const ori = t.CON_BY_ID['Ori'].stars[5];
        return {
            hour: t.state.hourView,
            chipVal: document.getElementById('time-chip-val').textContent,
            oriY: xy[ori].y, oriX: xy[ori].x,
            resetHidden: document.getElementById('time-reset').classList.contains('hidden'),
            score: t.state.score,
            poolLen: t.state.pool.length,
            chipShifted: document.getElementById('time-chip').classList.contains('shifted'),
        };
    });
    console.log('po +2h: godzina =', after.hour, '(oczekiwane 22) | chip =', after.chipVal);
    console.log('  Orion przesunal sie: x', before.oriX.toFixed(0), '->', after.oriX.toFixed(0), '| y', before.oriY.toFixed(0), '->', after.oriY.toFixed(0));
    console.log('  punkty nienaruszone =', after.score, '(oczekiwane 42) | pula =', after.poolLen, '| reset widoczny =', !after.resetHidden, '| chip podswietlony =', after.chipShifted);

    // minus do granicy 17 i test blokady
    for (let i = 0; i < 6; i++) { await page.click('#time-minus'); await wait(80); }
    const atMin = await page.evaluate(() => ({
        hour: window.__skytest.state.hourView,
        minusDisabled: document.getElementById('time-minus').disabled,
    }));
    console.log('po 6x minus: godzina =', atMin.hour, '(oczekiwane 17 — granica) | minus zablokowany =', atMin.minusDisabled, '(oczekiwane true)');

    // reset — powrot do godziny zawodow
    await page.click('#time-reset');
    await wait(200);
    const reset = await page.evaluate(() => ({
        hour: window.__skytest.state.hourView,
        resetHidden: document.getElementById('time-reset').classList.contains('hidden'),
    }));
    console.log('po resecie: godzina =', reset.hour, '(oczekiwane 20) | reset ukryty =', reset.resetHidden);

    // synchronizacja z suwakiem nauki
    await page.click('[data-mode="nauka"]');
    await wait(300);
    await page.evaluate(() => {
        const slider = document.getElementById('hour-slider');
        slider.value = 23;
        slider.dispatchEvent(new Event('input'));
    });
    await wait(250);
    const sync = await page.evaluate(() => ({
        hour: window.__skytest.state.hourView,
        chipVal: document.getElementById('time-chip-val').textContent,
    }));
    console.log('suwak nauki 23: godzina =', sync.hour, '| chip =', sync.chipVal, '(oczekiwane 23:00 — synchronizacja)');

    // i w druga strone: chip aktualizuje suwak
    await page.click('#time-minus');
    await wait(150);
    const sync2 = await page.evaluate(() => ({
        hour: window.__skytest.state.hourView,
        sliderVal: document.getElementById('hour-slider') ? document.getElementById('hour-slider').value : 'brak',
    }));
    console.log('chip minus: godzina =', sync2.hour, '| suwak =', sync2.sliderVal, '(oczekiwane 22/22)');

    // zrzut z kontrolka
    await page.click('[data-mode="rysuj"]');
    await wait(400);
    await page.screenshot({ path: 'shots/time-control.png' });

    console.log('bledy:', errors.length ? errors : 'brak');
    await browser.close();
})().catch(e => { console.error('CRASH:', e.message); process.exit(1); });
