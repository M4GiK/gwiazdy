/* ============================================================
   Gwiazdozbiory — aplikacja zawodowa
   Niebo z Krakowa (50.06N, 19.94E) na 19.12.2026
   ============================================================ */
'use strict';

/* ---------------- dane ---------------- */

const LAT = SKYDATA.lat, LON = SKYDATA.lon;
const STARS = SKYDATA.stars;  // [ra, dec, mag, bv, (nazwa?)]
const CONS = SKYDATA.constellations;
const CON_BY_ID = {};
CONS.forEach(c => CON_BY_ID[c.id] = c);

/* mapa krawedzi: "a,b" -> [conId, ...] — do walidacji rysowania */
const EDGE_MAP = {};
CONS.forEach(c => {
    c.edges.forEach(([a, b]) => {
        const k = a + ',' + b;
        (EDGE_MAP[k] = EDGE_MAP[k] || []).push(c.id);
    });
});

/* aliasy akceptowane przy nazywaniu */
const ALIASES = {
    'UMa': ['wielki woz', 'wielki woz z gwiazdami', 'woz'],
    'UMi': ['maly woz'],
    'WozW': ['wielka niedzwiedzica', 'asteryzm wielkiego wozu'],
    'WozM': ['mala niedzwiedzica', 'maly woz z gwiazdami'],
    'Ori': ['orion mysliwy'],
    'Cas': ['kasiopeja'],
};

/* ---------------- stan aplikacji ---------------- */

const state = {
    mode: 'rysuj',
    hourGame: 20,          // godzina CET trybow gry
    hourView: 20,          // godzina widoku nieba (wszystkie tryby — przesuwanie nie resetuje gry)
    tiers: { 1: true, 2: true, 3: false },
    magCut: 4.2,
    pool: [],              // id gwiazdozbiorow w grze
    score: 0,
    solved: {},            // conId -> true
    startTime: Date.now(),
    sound: true,
    showPlanets: true,
    showStarNames: true,
    dirty: true,
    // tryb rysuj
    draw: null,
    // tryb nazwij
    selected: null,        // zaznaczony gwiazdozbior (tryb 2) / podswietlony (tryb 4)
};

function resetDrawState() {
    state.draw = {
        selStar: -1,
        edges: [],       // {a, b}
        mistakes: 0,
        phase: 'drawing',
        pendingCon: null,
    };
}
resetDrawState();

/* efekty przejściowe na canvas: {type:'goodEdge'|'badEdge'|'badStar'|'goodStar', a, b, x, y, t0} */
let effects = [];

/* ---------------- widocznosc i pula ---------------- */

function gameJD(hourCET) {
    const utc = new Date(Date.UTC(2026, 11, 19, hourCET - 1, 0, 0));
    return julianDateUTC(utc);
}

function visibilityFrac(con, jd) {
    let up = 0;
    con.stars.forEach(si => {
        const s = STARS[si];
        if (altaz(s[0], s[1], jd, LAT, LON).alt > 3) up++;
    });
    return up / con.stars.length;
}

function computePool() {
    const jd = gameJD(state.hourGame);
    let list = CONS.filter(c => state.tiers[c.tier] && visibilityFrac(c, jd) >= 0.75);
    /* asteryzm (np. Wielki Woz) wypiera z puli pelny gwiazdozbior (np. Wielka Niedzwiedzice) */
    const ids = new Set(list.map(c => c.id));
    list = list.filter(c => !(c.asterism === undefined && [...ids].some(id => {
        const e = CON_BY_ID[id];
        return e.asterism && e.parent === c.id;
    })));
    state.pool = list.map(c => c.id);
}

/* ---------------- projekcja i cache pozycji ---------------- */

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let CX = 0, CY = 0, RAD = 0;

/* pozycje azymutalne: alt/az/xy dla kazdej gwiazdy */
let starXY = [];  // {x, y, alt, az, vis}

function currentJD() {
    return gameJD(state.hourView);
}

/* wspolna zmiana godziny widoku — nie rusza puli, punktow ani postepu */
function setViewHour(h) {
    state.hourView = Math.max(17, Math.min(23, h));
    computePositions();
    state.dirty = true;
    updateTimeChip();
    const slider = document.getElementById('hour-slider');
    if (slider) {
        slider.value = state.hourView;
        const tv = document.querySelector('.time-val');
        if (tv) tv.textContent = state.hourView + ':00';
    }
}

function updateTimeChip() {
    const val = document.getElementById('time-chip-val');
    if (!val) return;
    val.textContent = state.hourView + ':00';
    const chip = document.getElementById('time-chip');
    const shifted = state.hourView !== state.hourGame;
    chip.classList.toggle('shifted', shifted);
    document.getElementById('time-reset').classList.toggle('hidden', !shifted);
    document.getElementById('time-minus').disabled = state.hourView <= 17;
    document.getElementById('time-plus').disabled = state.hourView >= 23;
}

let planetXY = [];

function computePositions() {
    const jd = currentJD();
    planetXY = planetPositions(jd).map(p => {
        const aa = altaz(p.ra, p.dec, jd, LAT, LON);
        const zd = Math.max(0, 90 - aa.alt);
        const r = RAD * zd / 90;
        const azr = aa.az * Math.PI / 180;
        return {
            x: CX - r * Math.sin(azr), y: CY - r * Math.cos(azr),
            alt: aa.alt, vis: aa.alt > -0.5, pl: p.pl, mag: p.mag, id: p.id,
        };
    });
    starXY = STARS.map(s => {
        const aa = altaz(s[0], s[1], jd, LAT, LON);
        const zd = Math.max(0, 90 - aa.alt);
        const r = RAD * zd / 90;
        const azr = aa.az * Math.PI / 180;
        /* polnoc u gory, wschod po lewej (niebo ogladane zniz nademna) */
        const x = CX - r * Math.sin(azr);
        const y = CY - r * Math.cos(azr);
        return { x, y, alt: aa.alt, az: aa.az, vis: aa.alt > -0.5 };
    });
}

function resize() {
    const wrap = document.getElementById('sky-wrap');
    DPR = window.devicePixelRatio || 1;
    W = wrap.clientWidth; H = wrap.clientHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    CX = W / 2; CY = H / 2;
    RAD = Math.min(W, H) / 2 - 34;
    if (RAD < 80) RAD = Math.min(W, H) / 2 - 8;
    computePositions();
    state.dirty = true;
}

/* ---------------- kolory gwiazd ---------------- */

function starColor(bv) {
    if (bv < 0.15) return '#bcd2ff';
    if (bv < 0.55) return '#e8eeff';
    if (bv < 0.9) return '#fff4e0';
    if (bv < 1.3) return '#ffd9a8';
    return '#ffbe8a';
}
const STAR_COLORS = STARS.map(s => starColor(s[3]));

function starRadius(mag) {
    return Math.max(0.55, Math.min(4.6, 3.3 - mag * 0.6));
}

/* sprite poswiaty dla jasnych gwiazd */
const glowSprite = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.25, 'rgba(200,220,255,0.18)');
    grad.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return c;
})();

/* ---------------- renderowanie ---------------- */

function inFigureSet() {
    /* indeksy gwiazd nalezacych do figur gwiazdozbiorow z puli — zawsze rysowane */
    const set = new Set();
    CONS.forEach(c => c.stars.forEach(i => set.add(i)));
    return set;
}
const FIG_STARS = inFigureSet();

function drawBackground() {
    /* ziemia poza horyzontem */
    ctx.fillStyle = '#04120c';
    ctx.fillRect(0, 0, W, H);

    /* kopula nieba */
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    const grad = ctx.createRadialGradient(CX, CY, 0, CX, CY, RAD);
    grad.addColorStop(0, '#0c1a33');
    grad.addColorStop(0.65, '#081226');
    grad.addColorStop(1, '#101c36');
    ctx.fillStyle = grad;
    ctx.fillRect(CX - RAD, CY - RAD, RAD * 2, RAD * 2);

    /* poswiata przy horyzoncie */
    const hg = ctx.createRadialGradient(CX, CY, RAD * 0.86, CX, CY, RAD);
    hg.addColorStop(0, 'rgba(70,90,130,0)');
    hg.addColorStop(1, 'rgba(90,110,150,0.22)');
    ctx.fillStyle = hg;
    ctx.fillRect(CX - RAD, CY - RAD, RAD * 2, RAD * 2);
    ctx.restore();

    /* obrys horyzontu */
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(140,170,220,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    /* kola wysokosci 30/60 stopni */
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = 'rgba(120,150,200,0.16)';
    ctx.lineWidth = 1;
    [30, 60].forEach(alt => {
        ctx.beginPath();
        ctx.arc(CX, CY, RAD * (90 - alt) / 90, 0, Math.PI * 2);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    /* kierunki swiata */
    const dirs = [
        ['N', 0], ['E', 90], ['S', 180], ['W', 270],
        ['NE', 45], ['SE', 135], ['SW', 225], ['NW', 315],
    ];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    dirs.forEach(([label, az]) => {
        const azr = az * Math.PI / 180;
        const rr = RAD + (label.length === 1 ? 17 : 13);
        const x = CX - rr * Math.sin(azr);
        const y = CY - rr * Math.cos(azr);
        const main = label.length === 1;
        ctx.font = (main ? 'bold 15px' : '10px') + ' "Avenir Next", system-ui, sans-serif';
        ctx.fillStyle = main ? 'rgba(255,209,102,0.85)' : 'rgba(140,165,205,0.5)';
        ctx.fillText(label, x, y);
    });

    /* opisy kol wysokosci */
    ctx.font = '9px system-ui';
    ctx.fillStyle = 'rgba(120,150,200,0.35)';
    ctx.textAlign = 'left';
    ctx.fillText('30°', CX + RAD * (90 - 30) / 90 + 3, CY - 9);
    ctx.fillText('60°', CX + RAD * (90 - 60) / 90 + 3, CY - 9);
}

function starVisibleToRender(i) {
    const p = starXY[i];
    if (!p.vis) return false;
    if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) return false;
    return STARS[i][2] <= state.magCut || FIG_STARS.has(i);
}

function drawStars() {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < STARS.length; i++) {
        if (!starVisibleToRender(i)) continue;
        const p = starXY[i];
        const mag = STARS[i][2];
        const r = starRadius(mag);
        if (mag < 1.8) {
            const gs = r * 9;
            ctx.drawImage(glowSprite, p.x - gs / 2, p.y - gs / 2, gs, gs);
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = STAR_COLORS[i];
        ctx.fill();
    }
    ctx.restore();
}

function conColor(cid) {
    if (state.solved[cid]) return { stroke: 'rgba(89,217,140,0.9)', width: 2.2 };
    return { stroke: 'rgba(120,165,220,0.55)', width: 1.4 };
}

function drawConLines(cid, stroke, width, dash) {
    const con = CON_BY_ID[cid];
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    con.edges.forEach(([a, b]) => {
        const pa = starXY[a], pb = starXY[b];
        if (!pa.vis && !pb.vis) return;
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
}

function conLabelPos(con) {
    /* srodek ciezkosci widocznych gwiazd figury */
    let sx = 0, sy = 0, n = 0;
    con.stars.forEach(i => {
        const p = starXY[i];
        if (p.vis && p.alt > 2) { sx += p.x; sy += p.y; n++; }
    });
    if (!n) return null;
    return { x: sx / n, y: sy / n };
}

function drawLabel(text, x, y, color, big) {
    ctx.font = (big ? 'bold 13px' : '11px') + ' "Avenir Next", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(4,8,16,0.75)';
    const w = ctx.measureText(text).width;
    ctx.fillRect(x - w / 2 - 5, y - 9, w + 10, 18);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawEdgePx(a, b, style, width) {
    const pa = starXY[a], pb = starXY[b];
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
}

const PLANET_COLORS = {
    Mercury: '#c8c4bc', Venus: '#fff2b8', Mars: '#ff9a66',
    Jupiter: '#f4e4c1', Saturn: '#e8cf92',
};

/* najwazniejsze gwiazdy — podpisy na niebie (polskie formy tam, gdzie uzywane) */
const STAR_LABELS = {
    Polaris: 'Gwiazda Polarna', Sirius: 'Syriusz', Betelgeuse: 'Betelgeza', Rigel: 'Rigel',
    Aldebaran: 'Aldebaran', Capella: 'Kapella', Procyon: 'Procion', Castor: 'Kastor',
    Pollux: 'Polluks', Deneb: 'Deneb', Vega: 'Wega', Altair: 'Altair', Regulus: 'Regulus',
    Mizar: 'Mizar', Algol: 'Algol', Dubhe: 'Dubhe', Merak: 'Merak',
};
let labeledStars = [];  // {idx, label} — wypelniane przy starcie

function initLabeledStars() {
    labeledStars = [];
    STARS.forEach((s, i) => {
        if (s[4] && STAR_LABELS[s[4]]) labeledStars.push({ idx: i, label: STAR_LABELS[s[4]] });
    });
}

function drawStarNames() {
    if (!state.showStarNames) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    ctx.font = '10px "Avenir Next", system-ui, sans-serif';
    const placed = [];
    labeledStars.forEach(ls => {
        if (!starVisibleToRender(ls.idx)) return;
        const p = starXY[ls.idx];
        if (!p.vis) return;
        const w = ctx.measureText(ls.label).width;
        /* domyslnie nad gwiazda; przy kolizji z inna etykieta — pod gwiazda */
        let bx = p.x + 4, by = p.y - 14;
        const overlap = placed.some(r => bx < r.x + r.w && bx + w + 6 > r.x && by < r.y + r.h && by + 13 > r.y);
        let ty;
        if (overlap) { by = p.y + 5; ty = p.y + 17; } else ty = p.y - 3;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(3,7,14,0.65)';
        ctx.fillRect(bx, by, w + 6, 13);
        ctx.fillStyle = 'rgba(185,205,235,0.85)';
        ctx.fillText(ls.label, bx + 3, ty);
        placed.push({ x: bx, y: by, w: w + 6, h: 13 });
    });
    ctx.restore();
}

function drawPlanets() {
    if (!state.showPlanets) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    planetXY.forEach(p => {
        if (!p.vis) return;
        if (p.x < -30 || p.x > W + 30 || p.y < -30 || p.y > H + 30) return;
        const color = PLANET_COLORS[p.id] || '#fff';
        /* poswiata */
        const gs = 30;
        ctx.drawImage(glowSprite, p.x - gs / 2, p.y - gs / 2, gs, gs);
        /* tarcza planety */
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        /* nazwa */
        ctx.font = 'bold 11px "Avenir Next", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(4,8,16,0.7)';
        const w = ctx.measureText(p.pl).width;
        ctx.fillRect(p.x + 7, p.y - 8, w + 8, 16);
        ctx.fillStyle = color;
        ctx.fillText(p.pl, p.x + 11, p.y);
    });
    ctx.restore();
}

function drawEffects(now) {
    effects = effects.filter(e => now - e.t0 < 650);
    effects.forEach(e => {
        const k = 1 - (now - e.t0) / 650;
        if (e.type === 'badEdge') {
            ctx.save();
            ctx.globalAlpha = k;
            drawEdgePx(e.a, e.b, 'rgba(255,80,80,0.9)', 2.5);
            ctx.restore();
        } else if (e.type === 'badStar') {
            ctx.save();
            ctx.globalAlpha = k;
            ctx.beginPath();
            ctx.arc(e.x, e.y, 12 + (1 - k) * 8, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,80,80,0.9)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        } else if (e.type === 'goodFlash') {
            ctx.save();
            ctx.globalAlpha = k;
            ctx.beginPath();
            ctx.arc(e.x, e.y, 10 + (1 - k) * 14, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(89,217,140,0.95)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        }
    });
    if (effects.length) state.dirty = true;
}

function render(now) {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    drawStars();
    drawPlanets();
    drawStarNames();

    const mode = state.mode;

    if (mode === 'nauka') {
        state.pool.forEach(cid => {
            if (cid === state.selected)
                drawConLines(cid, 'rgba(255,209,102,0.95)', 2.4);
            else
                drawConLines(cid, 'rgba(110,160,225,0.6)', 1.4);
        });
        state.pool.forEach(cid => {
            const con = CON_BY_ID[cid];
            const pos = conLabelPos(con);
            if (pos) {
                const sel = cid === state.selected;
                drawLabel(con.pl, pos.x, pos.y - 14, sel ? '#ffd166' : 'rgba(160,200,245,0.9)', sel);
            }
        });
    } else if (mode === 'nazwij' || mode === 'przeciagnij') {
        state.pool.forEach(cid => {
            if (state.solved[cid]) drawConLines(cid, 'rgba(89,217,140,0.9)', 2.2);
            else if (cid === state.selected) drawConLines(cid, 'rgba(255,209,102,0.95)', 2.4);
            else drawConLines(cid, 'rgba(120,165,220,0.55)', 1.4);
        });
        state.pool.forEach(cid => {
            if (!state.solved[cid]) return;
            const pos = conLabelPos(CON_BY_ID[cid]);
            if (pos) drawLabel(CON_BY_ID[cid].pl, pos.x, pos.y - 14, '#59d98c', false);
        });
    } else if (mode === 'rysuj') {
        /* rozwiazane */
        state.pool.forEach(cid => {
            if (state.solved[cid]) drawConLines(cid, 'rgba(89,217,140,0.9)', 2.2);
        });
        state.pool.forEach(cid => {
            if (!state.solved[cid]) return;
            const pos = conLabelPos(CON_BY_ID[cid]);
            if (pos) drawLabel(CON_BY_ID[cid].pl, pos.x, pos.y - 14, '#59d98c', false);
        });
        /* poprawne krawedzie uzytkownika */
        ctx.save();
        ctx.beginPath();
        ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
        ctx.clip();
        state.draw.edges.forEach(e => drawEdgePx(e.a, e.b, 'rgba(255,209,102,0.95)', 2.2));
        ctx.restore();
        /* zaznaczona gwiazda */
        if (state.draw.selStar >= 0) {
            const p = starXY[state.draw.selStar];
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 1.8;
            ctx.stroke();
        }
    }

    drawEffects(now || performance.now());
}

/* petla renderujaca — rysuje tylko gdy trzeba */
function loop() {
    if (state.dirty) {
        render(performance.now());
        state.dirty = false;
    } else if (effects.length) {
        render(performance.now());
    }
    requestAnimationFrame(loop);
}

/* ---------------- dzwiek ---------------- */

let audioCtx = null;
function beep(freqs, dur, type, vol) {
    if (!state.sound) return;
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        let t = audioCtx.currentTime;
        freqs.forEach(f => {
            const o = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            o.type = type || 'sine';
            o.frequency.value = f;
            g.gain.setValueAtTime(vol || 0.07, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            o.connect(g); g.connect(audioCtx.destination);
            o.start(t); o.stop(t + dur);
            t += dur * 0.8;
        });
    } catch (e) { /* brak audio — pomijam */ }
}
const sndGood = () => beep([620, 880], 0.11, 'sine', 0.06);
const sndBad = () => beep([170], 0.18, 'square', 0.035);
const sndWin = () => beep([523, 659, 784, 1047], 0.13, 'sine', 0.06);

/* ---------------- dopasowywanie nazw ---------------- */

function normName(s) {
    return s.toLowerCase().trim()
        .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e')
        .replace(/ł/g, 'l').replace(/ń/g, 'n').replace(/ó/g, 'o')
        .replace(/ś/g, 's').replace(/[źż]/g, 'z')
        .replace(/\s+/g, ' ');
}

function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    const d = [];
    for (let i = 0; i <= m; i++) d[i] = [i];
    for (let j = 0; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
            d[i][j] = Math.min(
                d[i - 1][j] + 1,
                d[i][j - 1] + 1,
                d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
    return d[m][n];
}

function nameMatches(input, con) {
    let inp = normName(input);
    if (!inp) return false;
    const target = normName(con.pl);
    if ((ALIASES[con.id] || []).some(al => inp === normName(al))) inp = target;
    if (inp === target) return true;
    const len = target.length;
    const tol = len >= 9 ? 2 : len >= 5 ? 1 : 0;
    return levenshtein(inp, target) <= tol;
}

/* ---------------- hit testing ---------------- */

function canvasPos(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}

function starAt(x, y, maxDist) {
    let best = -1, bestD = maxDist || 14;
    for (let i = 0; i < STARS.length; i++) {
        if (!starVisibleToRender(i)) continue;
        const p = starXY[i];
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = i; }
    }
    return best;
}

function distToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function constellationAt(x, y, maxDist) {
    let best = null, bestD = maxDist || 28;
    state.pool.forEach(cid => {
        const con = CON_BY_ID[cid];
        con.edges.forEach(([a, b]) => {
            const pa = starXY[a], pb = starXY[b];
            if (!pa.vis && !pb.vis) return;
            const d = distToSeg(x, y, pa.x, pa.y, pb.x, pb.y);
            if (d < bestD) { bestD = d; best = cid; }
        });
        con.stars.forEach(i => {
            const p = starXY[i];
            if (!p.vis) return;
            const d = Math.hypot(p.x - x, p.y - y) - 4;
            if (d < bestD) { bestD = d; best = cid; }
        });
    });
    return best;
}

/* ---------------- pomocnicze UI ---------------- */

const hintEl = document.getElementById('sky-hint');
let hintTimer = null;
function showHint(text, cls, sticky) {
    hintEl.textContent = text;
    hintEl.className = 'sky-hint visible' + (cls ? ' ' + cls : '');
    clearTimeout(hintTimer);
    if (!sticky) hintTimer = setTimeout(() => hintEl.classList.remove('visible'), 2600);
}
function hideHint() { hintEl.classList.remove('visible'); clearTimeout(hintTimer); }

function addScore(n) {
    state.score += n;
    document.getElementById('score-val').textContent = state.score;
}

function solvedCount() {
    return state.pool.filter(cid => state.solved[cid]).length;
}

/* ---------------- dzwignia trybow: panel ---------------- */

const panel = document.getElementById('panel');

function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

let chipOrder = [];

function renderPanel() {
    const m = state.mode;
    let html = '';

    if (m === 'rysuj') {
        html += `<div class="panel-section">
          <h3>Tryb 1 — Narysuj i nazwij</h3>
          <p>Klikaj gwiazdy, aby połączyć je liniami — rysujesz jak ołówkiem: po każdej linii możesz kontynuować od ostatniej gwiazdy. Kliknięcie zaznaczonej gwiazdy lub pustego nieba kończy ciąg. Błędne linie kosztują punkt. Gdy figura jest gotowa, naciśnij <b>„Gotowe"</b> i wpisz nazwę.</p>
          <div class="stats-line" style="margin-top:8px"><span>Postęp</span><b>${solvedCount()} / ${state.pool.length}</b></div>
          <div class="progress-bar"><div style="width:${solvedCount() / state.pool.length * 100}%"></div></div>
          <div class="stats-line"><span>Narysowane linie</span><b id="draw-edge-count">${state.draw.edges.length}</b></div>
          <div class="stats-line"><span>Błędy</span><b id="draw-mistakes">${state.draw.mistakes}</b></div>
          <div class="btn-row">
            <button class="btn" id="done-btn">Gotowe</button>
            <button class="btn secondary" id="undo-btn">Cofnij linię</button>
            <button class="btn secondary" id="clear-btn">Wyczyść</button>
          </div>
          <div id="naming-box"></div>
          <div class="msg" id="draw-msg"></div>
        </div>`;
    } else if (m === 'nazwij') {
        html += `<div class="panel-section">
          <h3>Tryb 2 — Nazwij zaznaczony</h3>
          <p>Na niebie zaznaczono linie gwiazdozbiorów. <b>Kliknij gwiazdozbiór</b> na niebie, a następnie wpisz jego nazwę.</p>
          <div class="stats-line" style="margin-top:8px"><span>Postęp</span><b>${solvedCount()} / ${state.pool.length}</b></div>
          <div class="progress-bar"><div style="width:${solvedCount() / state.pool.length * 100}%"></div></div>
          <div id="naming-box"></div>
          <div class="msg" id="nazwij-msg"></div>
        </div>`;
    } else if (m === 'przeciagnij') {
        html += `<div class="panel-section">
          <h3>Tryb 3 — Przeciągnij nazwy</h3>
          <p>Przeciągnij nazwy z listy na pasujące gwiazdozbiory na niebie.</p>
          <div class="stats-line" style="margin-top:8px"><span>Postęp</span><b>${solvedCount()} / ${state.pool.length}</b></div>
          <div class="progress-bar"><div style="width:${solvedCount() / state.pool.length * 100}%"></div></div>
        </div>
        <div class="panel-section">
          <h3>Nazwy do rozmieszczenia</h3>
          <div class="chips" id="chips"></div>
        </div>`;
    } else if (m === 'nauka') {
        html += `<div class="panel-section">
          <h3>Tryb 4 — Nauka</h3>
          <p>Wszystkie gwiazdozbiory są zaznaczone i podpisane. Kliknij gwiazdozbiór na niebie lub na liście, aby poznać ciekawostki.</p>
          <div class="settings-row" style="margin-top:10px">
            <label>Godzina (CET)</label>
          </div>
          <div class="time-slider-row">
            <input type="range" id="hour-slider" min="17" max="23" step="1" value="${state.hourView}">
            <span class="time-val">${state.hourView}:00</span>
          </div>
          <div class="vis-note">Przesuń, aby zobaczyć, jak niebo zmienia się w ciągu wieczoru 19.12.2026.</div>
        </div>
        <div class="panel-section" id="con-info-box">
          <h3>Gwiazdozbiory</h3>
          <div class="con-list" id="con-list"></div>
          <div id="con-desc-box"></div>
        </div>`;
    }

    /* ustawienia wspolne */
    html += `<details class="panel-section settings">
      <summary>Ustawienia zawodów</summary>
      <div class="settings-body">
        <div class="settings-row">
          <label>Godzina symulacji (CET)</label>
          <select id="set-hour">${[17,18,19,20,21,22,23].map(h => `<option value="${h}" ${h === state.hourGame ? 'selected' : ''}>${h}:00</option>`).join('')}</select>
        </div>
        <div class="settings-row">
          <label>Poziomy trudności</label>
          <div class="tier-checks">
            <label><input type="checkbox" id="tier1" ${state.tiers[1] ? 'checked' : ''}> łatwe</label>
            <label><input type="checkbox" id="tier2" ${state.tiers[2] ? 'checked' : ''}> średnie</label>
            <label><input type="checkbox" id="tier3" ${state.tiers[3] ? 'checked' : ''}> trudne</label>
          </div>
        </div>
        <div class="settings-row">
          <label>Pokazuj planety z nazwami</label>
          <input type="checkbox" id="set-planets" ${state.showPlanets ? 'checked' : ''} style="accent-color:var(--accent);width:16px;height:16px">
        </div>
        <div class="settings-row">
          <label>Podpisy najważniejszych gwiazd</label>
          <input type="checkbox" id="set-starnames" ${state.showStarNames ? 'checked' : ''} style="accent-color:var(--accent);width:16px;height:16px">
        </div>
        <div class="settings-row">
          <label>Liczba gwiazd na niebie</label>
          <select id="set-magcut">
            <option value="3.4" ${state.magCut === 3.4 ? 'selected' : ''}>mało — łatwiej</option>
            <option value="4.2" ${state.magCut === 4.2 ? 'selected' : ''}>średnio</option>
            <option value="5.2" ${state.magCut === 5.2 ? 'selected' : ''}>realistycznie</option>
          </select>
        </div>
        <div class="vis-note">W puli zawodów: <b id="pool-count">${state.pool.length}</b> gwiazdozbiorów. Zmiana ustawień resetuje postęp i punkty.</div>
      </div>
    </details>`;

    panel.innerHTML = html;
    bindPanelEvents();
    if (m === 'przeciagnij') renderChips();
    if (m === 'nauka') renderConList();
    if (m === 'rysuj') updateNamingBox();
    if (m === 'nazwij') updateNamingBoxNazwij();
}

function bindPanelEvents() {
    const sh = document.getElementById('set-hour');
    if (sh) sh.onchange = () => applySettings();
    ['tier1', 'tier2', 'tier3'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.onchange = () => applySettings();
    });
    const mc = document.getElementById('set-magcut');
    if (mc) mc.onchange = () => applySettings();
    const sp = document.getElementById('set-planets');
    if (sp) sp.onchange = () => {
        state.showPlanets = sp.checked;
        state.dirty = true;
    };
    const sn = document.getElementById('set-starnames');
    if (sn) sn.onchange = () => {
        state.showStarNames = sn.checked;
        state.dirty = true;
    };

    if (state.mode === 'rysuj') {
        const done = document.getElementById('done-btn');
        if (done) done.onclick = onDoneDrawing;
        const undo = document.getElementById('undo-btn');
        if (undo) undo.onclick = undoEdge;
        const clr = document.getElementById('clear-btn');
        if (clr) clr.onclick = clearDrawing;
    }
    if (state.mode === 'nauka') {
        const slider = document.getElementById('hour-slider');
        if (slider) slider.oninput = () => setViewHour(parseInt(slider.value, 10));
    }
}

function applySettings() {
    const h = document.getElementById('set-hour');
    if (h) state.hourGame = parseInt(h.value, 10);
    state.tiers = {
        1: document.getElementById('tier1').checked,
        2: document.getElementById('tier2').checked,
        3: document.getElementById('tier3').checked,
    };
    const mc = document.getElementById('set-magcut');
    if (mc) state.magCut = parseFloat(mc.value);
    resetGame(false);
}

function resetGame(rerender = true) {
    computePool();
    state.solved = {};
    state.score = 0;
    document.getElementById('score-val').textContent = '0';
    state.startTime = Date.now();
    state.selected = null;
    resetDrawState();
    chipOrder = shuffle(state.pool);
    state.hourView = state.hourGame;
    computePositions();
    state.dirty = true;
    updateTimeChip();
    if (rerender) renderPanel();
}

/* ---------------- tryb 3: chips i drag & drop ---------------- */

function renderChips() {
    const box = document.getElementById('chips');
    if (!box) return;
    box.innerHTML = '';
    chipOrder.forEach(cid => {
        const con = CON_BY_ID[cid];
        const el = document.createElement('div');
        el.className = 'chip' + (state.solved[cid] ? ' solved' : '');
        el.textContent = con.pl;
        el.dataset.con = cid;
        if (!state.solved[cid]) {
            el.addEventListener('pointerdown', ev => startChipDrag(ev, cid, el));
        }
        box.appendChild(el);
    });
}

const ghost = document.getElementById('drag-ghost');
let dragState = null;

function startChipDrag(ev, cid, el) {
    ev.preventDefault();
    el.classList.add('dragging');
    dragState = { cid, el };
    ghost.textContent = CON_BY_ID[cid].pl;
    ghost.classList.remove('hidden');
    moveGhost(ev.clientX, ev.clientY);
    document.addEventListener('pointermove', onChipDragMove);
    document.addEventListener('pointerup', onChipDragEnd, { once: true });
}

function moveGhost(x, y) {
    ghost.style.left = x + 'px';
    ghost.style.top = y + 'px';
}

function onChipDragMove(ev) {
    if (!dragState) return;
    moveGhost(ev.clientX, ev.clientY);
}

function onChipDragEnd(ev) {
    document.removeEventListener('pointermove', onChipDragMove);
    if (!dragState) return;
    const { cid, el } = dragState;
    dragState = null;
    el.classList.remove('dragging');

    const r = canvas.getBoundingClientRect();
    const inside = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
    if (!inside) { ghost.classList.add('hidden'); return; }

    const x = ev.clientX - r.left, y = ev.clientY - r.top;
    const target = constellationAt(x, y, 34);

    if (!target) {
        ghost.classList.add('hidden');
        showHint('Upuść nazwę blisko linii gwiazdozbioru', null);
        return;
    }
    if (state.solved[target]) {
        ghost.classList.add('hidden');
        showHint('Ten gwiazdozbiór jest już podpisany', null);
        return;
    }
    if (target === cid) {
        ghost.classList.add('hidden');
        onSolved(target, 3);
    } else {
        /* zle — animacja i zwrot */
        addScore(-1);
        sndBad();
        ghost.classList.add('shake');
        showHint('Źle! To nie jest ' + CON_BY_ID[cid].pl + ' (−1 pkt)', 'bad');
        setTimeout(() => {
            ghost.classList.add('hidden');
            ghost.classList.remove('shake');
        }, 420);
    }
}

/* ---------------- rozwiazywanie (wspolne) ---------------- */

function onSolved(cid, pts) {
    state.solved[cid] = true;
    addScore(pts);
    sndWin();
    const pos = conLabelPos(CON_BY_ID[cid]);
    if (pos) effects.push({ type: 'goodFlash', x: pos.x, y: pos.y, t0: performance.now() });
    showHint('Dobrze! ' + CON_BY_ID[cid].pl + ' (+' + pts + ' pkt)', 'good');
    if (solvedCount() === state.pool.length) {
        setTimeout(() => showHint('Wszystkie gwiazdozbiory odgadnione! Gratulacje! Twój wynik: ' + state.score + ' pkt', 'good', true), 700);
    }
    state.selected = null;
    state.dirty = true;
    renderPanel();
}

/* ---------------- tryb 2: nazywanie zaznaczonych ---------------- */

function updateNamingBoxNazwij() {
    const box = document.getElementById('naming-box');
    if (!box) return;
    if (!state.selected || state.solved[state.selected]) {
        box.innerHTML = '<p style="margin-top:10px;font-size:13px;color:var(--text-dim)">Kliknij gwiazdozbiór na niebie…</p>';
        return;
    }
    box.innerHTML = `
      <div class="answer-row">
        <input class="answer-input" id="name-input" placeholder="Nazwa gwiazdozbioru…" autocomplete="off" autocapitalize="off">
        <button class="btn" id="name-ok">OK</button>
      </div>`;
    const input = document.getElementById('name-input');
    input.focus();
    const submit = () => {
        const cid = state.selected;
        if (!cid) return;
        if (nameMatches(input.value, CON_BY_ID[cid])) {
            onSolved(cid, 5);
        } else {
            addScore(-1);
            sndBad();
            input.classList.add('input-error');
            showMsg('nazwij-msg', 'Nie zgadza się — spróbuj ponownie (−1 pkt)', 'bad');
            setTimeout(() => input.classList.remove('input-error'), 450);
        }
    };
    document.getElementById('name-ok').onclick = submit;
    input.onkeydown = e => { if (e.key === 'Enter') submit(); };
}

function showMsg(id, text, cls) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.className = 'msg visible ' + cls;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('visible'), 3500);
}

/* ---------------- tryb 1: rysowanie ---------------- */

function edgeKey(a, b) {
    return a < b ? a + ',' + b : b + ',' + a;
}

function onCanvasClickRysuj(x, y) {
    const d = state.draw;
    if (d.phase === 'naming') return; /* trwa nazywanie */
    const si = starAt(x, y, 15);
    if (si < 0) {
        d.selStar = -1;
        state.dirty = true;
        return;
    }
    if (d.selStar < 0) {
        d.selStar = si;
        state.dirty = true;
        return;
    }
    if (d.selStar === si) {
        d.selStar = -1;
        state.dirty = true;
        return;
    }
    /* proba polaczenia — mechanika lancuchowa: rysujesz jak olowkiem,
       po kazdej linii mozesz kontynuowac od ostatniej gwiazdy.
       klikniecie tej samej gwiazdy lub pustego nieba konczy lancuch */
    const a = d.selStar, b = si;
    const k = edgeKey(a, b);

    if (d.edges.some(e => edgeKey(e.a, e.b) === k)) {
        d.selStar = b;
        showHint('Ta linia już jest narysowana', null);
        state.dirty = true;
        return;
    }
    const owners = EDGE_MAP[k] || [];
    if (!owners.length) {
        d.mistakes++;
        addScore(-1);
        sndBad();
        effects.push({ type: 'badEdge', a, b, t0: performance.now() });
        showHint('Ta linia nie pasuje do żadnego gwiazdozbioru (−1 pkt)', 'bad');
        d.selStar = a; /* zostajesz przy gwieździe, z której próbowałeś — możesz spróbować innego połączenia */
        refreshDrawStats();
        state.dirty = true;
        return;
    }
    /* poprawna krawedz — lancuch przechodzi na gwiazde b */
    d.edges.push({ a, b });
    d.selStar = b;
    sndGood();
    refreshDrawStats();
    state.dirty = true;
}

function refreshDrawStats() {
    const el = document.getElementById('draw-edge-count');
    if (el) el.textContent = state.draw.edges.length;
    const em = document.getElementById('draw-mistakes');
    if (em) em.textContent = state.draw.mistakes;
}

function undoEdge() {
    const d = state.draw;
    if (d.phase === 'naming') return;
    if (d.edges.length) {
        d.edges.pop();
        refreshDrawStats();
        state.dirty = true;
    }
}

function clearDrawing() {
    const d = state.draw;
    if (d.phase === 'naming') return;
    d.edges = [];
    d.selStar = -1;
    refreshDrawStats();
    state.dirty = true;
}

function onDoneDrawing() {
    const d = state.draw;
    if (d.phase === 'naming') return;
    if (!d.edges.length) {
        showMsg('draw-msg', 'Narysuj najpierw kilka linii, klikając gwiazdy.', 'info');
        return;
    }
    /* kandydaci = przeciecie wlascicieli wszystkich narysowanych krawedzi */
    let cand = null;
    d.edges.forEach(e => {
        const owners = EDGE_MAP[edgeKey(e.a, e.b)] || [];
        if (cand === null) cand = owners.slice();
        else cand = cand.filter(c => owners.includes(c));
    });
    if (!cand || !cand.length) {
        showMsg('draw-msg', 'Te linie należą do kilku różnych gwiazdozbiorów — cofnij te, które nie pasują.', 'bad');
        return;
    }
    const cid = state.pool.find(p => cand.includes(p)) || cand[0];
    const con = CON_BY_ID[cid];
    const total = con.edges.length;
    const required = Math.min(5, total);
    const n = d.edges.length;
    if (n < required) {
        showMsg('draw-msg', `Za mało linii — narysuj co najmniej ${required} (masz ${n}).`, 'info');
        return;
    }
    if (state.solved[cid]) {
        showMsg('draw-msg', 'Ten gwiazdozbiór już został znaleziony!', 'info');
        return;
    }
    if (!state.pool.includes(cid)) {
        showMsg('draw-msg', 'Brawo — to gwiazdozbiór ' + con.pl + ', ale nie ma go w puli tych zawodów (sprawdź ustawienia).', 'info');
        return;
    }
    /* rozpoznano! przejdz do nazywania */
    d.phase = 'naming';
    d.pendingCon = cid;
    sndWin();
    updateNamingBox();
    showMsg('draw-msg', 'Gwiazdozbiór rozpoznany! Teraz wpisz jego nazwę — za rysunek i nazwę do zdobycia 15 pkt.', 'good');
}

function updateNamingBox() {
    const box = document.getElementById('naming-box');
    if (!box) return;
    const d = state.draw;
    if (d.phase !== 'naming') { box.innerHTML = ''; return; }
    box.innerHTML = `
      <div class="answer-row">
        <input class="answer-input" id="draw-name-input" placeholder="Jak nazywa się ten gwiazdozbiór?" autocomplete="off" autocapitalize="off">
        <button class="btn" id="draw-name-ok">OK</button>
      </div>
      <div class="btn-row">
        <button class="btn secondary" id="draw-giveup">Nie wiem — pokaż nazwę</button>
        <button class="btn secondary" id="draw-back">← Wróć do rysowania</button>
      </div>`;
    const input = document.getElementById('draw-name-input');
    input.focus();
    const cid = d.pendingCon;
    const submit = () => {
        if (nameMatches(input.value, CON_BY_ID[cid])) {
            d.phase = 'drawing';
            d.edges = [];
            d.pendingCon = null;
            onSolved(cid, 15);
        } else {
            addScore(-2);
            sndBad();
            input.classList.add('input-error');
            showMsg('draw-msg', 'Nie zgadza się — spróbuj ponownie (−2 pkt)', 'bad');
            setTimeout(() => input.classList.remove('input-error'), 450);
        }
    };
    document.getElementById('draw-name-ok').onclick = submit;
    input.onkeydown = e => { if (e.key === 'Enter') submit(); };
    document.getElementById('draw-giveup').onclick = () => {
        /* pokaz odpowiedz, gwiazdozbior zaliczony tylko za rysunek (+10) */
        d.phase = 'drawing';
        d.edges = [];
        d.pendingCon = null;
        state.solved[cid] = true;
        addScore(10);
        sndGood();
        showHint('To jest: ' + CON_BY_ID[cid].pl + ' — tylko +10 pkt za rysunek', null);
        state.dirty = true;
        renderPanel();
    };
    document.getElementById('draw-back').onclick = () => {
        d.phase = 'drawing';
        d.pendingCon = null;
        updateNamingBox();
    };
}

/* ---------------- tryb 4: nauka ---------------- */

function renderConList() {
    const box = document.getElementById('con-list');
    if (!box) return;
    box.innerHTML = '';
    state.pool.forEach(cid => {
        const con = CON_BY_ID[cid];
        const el = document.createElement('div');
        el.className = 'con-item' + (cid === state.selected ? ' selected' : '');
        el.innerHTML = `<span class="dot"></span> ${con.pl} <span class="tier-badge">${['', 'łatwy', 'średni', 'trudny'][con.tier]}</span>`;
        el.onclick = () => selectConNauka(cid);
        box.appendChild(el);
    });
    renderConDesc();
}

function renderConDesc() {
    const box = document.getElementById('con-desc-box');
    if (!box) return;
    if (!state.selected) { box.innerHTML = ''; return; }
    const con = CON_BY_ID[state.selected];
    /* najjasniejsza nazwana gwiazda */
    let brightName = '';
    let bestMag = 99;
    con.stars.forEach(i => {
        if (STARS[i][2] < bestMag) { bestMag = STARS[i][2]; brightName = STARS[i][4] || ''; }
    });
    box.innerHTML = `
      <div style="margin-top:12px;border-top:1px solid var(--panel-border);padding-top:11px">
        <div class="con-title-line">${con.pl}</div>
        <div class="con-desc">${con.desc}</div>
        ${brightName ? `<div class="stats-line" style="margin-top:6px"><span>Najjaśniejsza gwiazda</span><b>${brightName}</b></div>` : ''}
      </div>`;
}

function selectConNauka(cid) {
    state.selected = state.selected === cid ? null : cid;
    renderConList();
    state.dirty = true;
}

/* ---------------- obsluga canvas ---------------- */

canvas.addEventListener('pointerdown', ev => {
    if (dragState) return;
    const p = canvasPos(ev);
    const m = state.mode;
    if (m === 'rysuj') {
        onCanvasClickRysuj(p.x, p.y);
    } else if (m === 'nazwij') {
        const cid = constellationAt(p.x, p.y, 26);
        if (cid && !state.solved[cid]) {
            state.selected = cid;
            state.dirty = true;
            updateNamingBoxNazwij();
            showMsg('nazwij-msg', '', 'info');
            document.getElementById('nazwij-msg').classList.remove('visible');
        } else if (cid && state.solved[cid]) {
            showHint('Ten jest już odgadnięty — wybierz inny', null);
        } else {
            state.selected = null;
            state.dirty = true;
            updateNamingBoxNazwij();
        }
    } else if (m === 'nauka') {
        const cid = constellationAt(p.x, p.y, 26);
        if (cid) selectConNauka(cid);
        else {
            /* podpowiedz nazwy jasnej gwiazdy */
            const si = starAt(p.x, p.y, 12);
            if (si >= 0 && STARS[si][4]) {
                showHint(STARS[si][4] + ' — jasność ' + STARS[si][2].toFixed(1) + ' mag', null);
            }
        }
    }
});

/* ---------------- przełączanie trybów ---------------- */

const MODE_HINTS = {
    rysuj: 'Klikaj gwiazdy i rysuj jak ołówkiem — klik zaznaczonej gwiazdy kończy ciąg',
    nazwij: 'Kliknij zaznaczony gwiazdozbiór i wpisz jego nazwę',
    przeciagnij: 'Przeciągnij nazwy z panelu na gwiazdozbiory',
    nauka: 'Klikaj gwiazdozbiory, aby poznać ich nazwy i ciekawostki',
};

function setMode(mode) {
    state.mode = mode;
    state.selected = null;
    document.querySelectorAll('.mode-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.mode === mode);
    });
    computePositions();
    renderPanel();
    state.dirty = true;
    showHint(MODE_HINTS[mode], null);
}

document.querySelectorAll('.mode-btn').forEach(b => {
    b.onclick = () => setMode(b.dataset.mode);
});

document.getElementById('reset-btn').onclick = () => {
    resetGame();
    showHint('Gra zresetowana — powodzenia!', null);
};

document.getElementById('panel-toggle').onclick = function () {
    panel.classList.toggle('collapsed');
    setTimeout(resize, 270);
};

document.getElementById('sound-toggle').onclick = function () {
    state.sound = !state.sound;
    this.textContent = state.sound ? '🔊' : '🔇';
};

document.getElementById('time-minus').onclick = () => setViewHour(state.hourView - 1);
document.getElementById('time-plus').onclick = () => setViewHour(state.hourView + 1);
document.getElementById('time-reset').onclick = () => {
    setViewHour(state.hourGame);
    showHint('Godzina zawodów: ' + state.hourGame + ':00', null);
};

/* ---------------- timer ---------------- */

setInterval(() => {
    const s = Math.floor((Date.now() - state.startTime) / 1000);
    const mm = Math.floor(s / 60), ss = s % 60;
    document.getElementById('timer-val').textContent = mm + ':' + String(ss).padStart(2, '0');
}, 1000);

/* ---------------- start ---------------- */

window.addEventListener('resize', resize);

if (window.innerWidth <= 900) panel.classList.add('collapsed');

initLabeledStars();
updateTimeChip();
computePool();
chipOrder = shuffle(state.pool);
resize();
renderPanel();
setMode('nauka');
requestAnimationFrame(loop);

/* haczyk testowy (nieuzywany w UI) */
window.__skytest = { starXY: () => starXY, state, STARS, CON_BY_ID, constellationAt, starAt, computePositions };
