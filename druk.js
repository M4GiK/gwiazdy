/* ============================================================
   Wersja drukowana — generowanie kart zawodow
   ============================================================ */
'use strict';

const LAT = SKYDATA.lat, LON = SKYDATA.lon;
const STARS = SKYDATA.stars;
const CONS = SKYDATA.constellations;
const CON_BY_ID = {};
CONS.forEach(c => CON_BY_ID[c.id] = c);

const FIG_STARS_PRINT = new Set();
CONS.forEach(c => c.stars.forEach(i => FIG_STARS_PRINT.add(i)));

function gameJDprint(hourCET) {
    return julianDateUTC(new Date(Date.UTC(2026, 11, 19, hourCET - 1, 0, 0)));
}

function visibilityFracPrint(con, jd) {
    let up = 0;
    con.stars.forEach(si => {
        const s = STARS[si];
        if (altaz(s[0], s[1], jd, LAT, LON).alt > 3) up++;
    });
    return up / con.stars.length;
}

function readConfig() {
    return {
        hour: parseInt(document.getElementById('set-hour').value, 10),
        tiers: {
            1: document.getElementById('tier1').checked,
            2: document.getElementById('tier2').checked,
            3: document.getElementById('tier3').checked,
        },
        magCut: parseFloat(document.getElementById('set-magcut').value),
        starNames: document.getElementById('set-starnames') ? document.getElementById('set-starnames').checked : true,
    };
}

function computePoolPrint(cfg) {
    const jd = gameJDprint(cfg.hour);
    let list = CONS.filter(c => cfg.tiers[c.tier] && visibilityFracPrint(c, jd) >= 0.75);
    const ids = new Set(list.map(c => c.id));
    list = list.filter(c => ![...ids].some(id => {
        const e = CON_BY_ID[id];
        return e.asterism && e.parent === c.id;
    }));
    return list.map(c => c.id);
}

function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/* ---------------- renderowanie mapy na bialym tle ---------------- */

const PLANET_COLORS_PRINT = {
    Mercury: 'Merkury', Venus: 'Wenus', Mars: 'Mars', Jupiter: 'Jowisz', Saturn: 'Saturn',
};

function projectPositions(jd, CX, CY, RAD) {
    const proj = radec => {
        const aa = altaz(radec[0], radec[1], jd, LAT, LON);
        const zd = Math.max(0, 90 - aa.alt);
        const r = RAD * zd / 90;
        const azr = aa.az * Math.PI / 180;
        return {
            x: CX - r * Math.sin(azr), y: CY - r * Math.cos(azr),
            alt: aa.alt, vis: aa.alt > -0.5,
        };
    };
    const stars = STARS.map(s => proj([s[0], s[1]]));
    const planets = planetPositions(jd).map(p => Object.assign(proj([p.ra, p.dec]), { pl: p.pl, id: p.id }));
    return { stars, planets };
}

/* mode: 'blank' | 'numbered' | 'key' */
function drawPrintMap(canvas, mode, cfg, pool, numbering) {
    const ctx = canvas.getContext('2d');
    const Wpx = canvas.width, Hpx = canvas.height;
    const CX = Wpx / 2, CY = Hpx / 2;
    const RAD = Wpx / 2 - 70;
    const jd = gameJDprint(cfg.hour);
    const pos = projectPositions(jd, CX, CY, RAD);
    const S = Wpx / 1700;  /* skala — rozmiary projektowano dla 1700px */

    ctx.clearRect(0, 0, Wpx, Hpx);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, Wpx, Hpx);

    /* spoidlo nieba — lekko szare tlo */
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#f4f4f4';
    ctx.fillRect(CX - RAD, CY - RAD, RAD * 2, RAD * 2);
    ctx.restore();

    /* obrys horyzontu */
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3 * S;
    ctx.stroke();

    /* kola wysokosci */
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    ctx.setLineDash([6 * S, 10 * S]);
    ctx.strokeStyle = '#bbb';
    ctx.lineWidth = 1.4 * S;
    [30, 60].forEach(alt => {
        ctx.beginPath();
        ctx.arc(CX, CY, RAD * (90 - alt) / 90, 0, Math.PI * 2);
        ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();

    /* kierunki swiata */
    const dirs = [['N', 0], ['E', 90], ['S', 180], ['W', 270], ['NE', 45], ['SE', 135], ['SW', 225], ['NW', 315]];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    dirs.forEach(([label, az]) => {
        const azr = az * Math.PI / 180;
        const rr = RAD + (label.length === 1 ? 42 : 30) * S;
        const x = CX - rr * Math.sin(azr);
        const y = CY - rr * Math.cos(azr);
        const main = label.length === 1;
        ctx.font = (main ? 'bold ' + 44 * S + 'px' : '26' + 'px') + ' system-ui, sans-serif';
        if (!main) ctx.font = '26px system-ui, sans-serif';
        ctx.fillStyle = main ? '#000' : '#999';
        ctx.fillText(label, x, y);
    });

    /* gwiazdy */
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, RAD, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < STARS.length; i++) {
        const p = pos.stars[i];
        if (!p.vis) continue;
        const mag = STARS[i][2];
        if (mag > cfg.magCut && !FIG_STARS_PRINT.has(i)) continue;
        const r = Math.max(2.0 * S, (7.6 - mag * 1.25) * S);
        if (mag < 1.5) {
            /* wiekszy dysek dla najjasniejszych */
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = mag > 4.2 ? 'rgba(0,0,0,0.62)' : '#000';
        ctx.fill();
    }

    /* planety — pierscien z podpisem */
    pos.planets.forEach(p => {
        if (!p.vis) return;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11 * S, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11 * S, 0, Math.PI * 2);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3 * S;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.5 * S, 0, Math.PI * 2);
        ctx.fillStyle = '#000';
        ctx.fill();
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        /* biale tlo pod tekst */
        const w = ctx.measureText(p.pl).width;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(p.x + 14 * S, p.y - 18 * S, w + 12, 36 * S);
        ctx.fillStyle = '#000';
        ctx.fillText(p.pl, p.x + 20 * S, p.y);
    });

    /* linie gwiazdozbiorow */
    if (mode !== 'blank') {
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.lineWidth = 2.6 * S;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        pool.forEach(cid => {
            const con = CON_BY_ID[cid];
            ctx.beginPath();
            con.edges.forEach(([a, b]) => {
                const pa = pos.stars[a], pb = pos.stars[b];
                if (!pa.vis && !pb.vis) return;
                ctx.moveTo(pa.x, pa.y);
                ctx.lineTo(pb.x, pb.y);
            });
            ctx.stroke();
        });
    }

    /* podpisy najwazniejszych gwiazd */
    const STAR_LABELS_PRINT = {
        Polaris: 'Gwiazda Polarna', Sirius: 'Syriusz', Betelgeuse: 'Betelgeza', Rigel: 'Rigel',
        Aldebaran: 'Aldebaran', Capella: 'Kapella', Procyon: 'Procion', Castor: 'Kastor',
        Pollux: 'Polluks', Deneb: 'Deneb', Vega: 'Wega', Altair: 'Altair', Regulus: 'Regulus',
        Mizar: 'Mizar', Algol: 'Algol', Dubhe: 'Dubhe', Merak: 'Merak',
    };
    if (cfg.starNames !== false) {
        ctx.font = '23px system-ui, sans-serif';
        const placed = [];
        for (let i = 0; i < STARS.length; i++) {
            const nm = STARS[i][4];
            if (!nm || !STAR_LABELS_PRINT[nm]) continue;
            const p = pos.stars[i];
            if (!p.vis) continue;
            if (STARS[i][2] > cfg.magCut) continue;
            const label = STAR_LABELS_PRINT[nm];
            const w = ctx.measureText(label).width;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            let bx = p.x + 12 * S, by = p.y - 34 * S;
            const hh = 30 * S;
            const overlap = placed.some(r => bx < r.x + r.w && bx + w + 10 > r.x && by < r.y + r.h && by + hh > r.y);
            if (overlap) by = p.y + 8 * S;
            ctx.fillStyle = 'rgba(255,255,255,0.82)';
            ctx.fillRect(bx - 4, by - hh / 2, w + 10, hh);
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillText(label, bx + 1, by);
            placed.push({ x: bx - 4, y: by - hh / 2, w: w + 10, h: hh });
        }
    }


    /* centroidy */
    function centroid(con) {
        let sx = 0, sy = 0, n = 0;
        con.stars.forEach(i => {
            const p = pos.stars[i];
            if (p.vis && p.alt > 2) { sx += p.x; sy += p.y; n++; }
        });
        return n ? { x: sx / n, y: sy / n } : null;
    }

    if (mode === 'numbered') {
        pool.forEach(cid => {
            const con = CON_BY_ID[cid];
            const c = centroid(con);
            if (!c) return;
            const num = numbering[cid];
            /* zakreslone numerki z bialym tlem */
            ctx.beginPath();
            ctx.arc(c.x, c.y - 34 * S, 26 * S, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.fill();
            ctx.beginPath();
            ctx.arc(c.x, c.y - 34 * S, 26 * S, 0, Math.PI * 2);
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 2.6 * S;
            ctx.stroke();
            ctx.font = 'bold 30px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#000';
            ctx.fillText(String(num), c.x, c.y - 34 * S + 1);
        });
    }

    if (mode === 'key') {
        pool.forEach(cid => {
            const con = CON_BY_ID[cid];
            const c = centroid(con);
            if (!c) return;
            const label = numbering[cid] + '. ' + con.pl;
            ctx.font = 'bold 32px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const w = ctx.measureText(label).width;
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.fillRect(c.x - w / 2 - 8, c.y - 52 * S, w + 16, 42 * S);
            ctx.strokeStyle = 'rgba(0,0,0,0.35)';
            ctx.lineWidth = 1.4 * S;
            ctx.strokeRect(c.x - w / 2 - 8, c.y - 52 * S, w + 16, 42 * S);
            ctx.fillStyle = '#000';
            ctx.fillText(label, c.x, c.y - 31 * S);
        });
    }

    ctx.restore();
}

/* ---------------- generowanie calego dokumentu ---------------- */

function generate() {
    const cfg = readConfig();
    const pool = computePoolPrint(cfg);
    if (!pool.length) {
        alert('Pusta pula gwiazdozbiorów — wybierz więcej poziomów lub inną godzinę.');
        return;
    }

    /* numeracja losowa wspolna dla kart 2/3 i klucza */
    const shuffled = shuffleArr(pool);
    const numbering = {};
    shuffled.forEach((cid, i) => numbering[cid] = i + 1);

    drawPrintMap(document.getElementById('canvas-blank'), 'blank', cfg, pool, numbering);
    drawPrintMap(document.getElementById('canvas-numbered'), 'numbered', cfg, pool, numbering);
    drawPrintMap(document.getElementById('canvas-numbered2'), 'numbered', cfg, pool, numbering);
    drawPrintMap(document.getElementById('canvas-key'), 'key', cfg, pool, numbering);

    /* godzina na kartach */
    document.querySelectorAll('.hour-print').forEach(el => el.textContent = cfg.hour + ':00');

    /* puste linie — karta 1 */
    const blankCount = Math.min(pool.length + 1, 13);
    const bl = document.getElementById('blank-lines-draw');
    bl.className = 'blank-lines' + (blankCount > 7 ? ' cols' : '');
    bl.innerHTML = Array.from({ length: blankCount }, () => '<div class="blank-line"></div>').join('');

    /* tabela numerow — karta 2 */
    const nt = document.getElementById('num-table');
    nt.innerHTML = shuffled.map((cid, i) =>
        `<div class="num-cell"><span class="n">${i + 1}</span><span class="ln"></span></div>`
    ).join('');

    /* lista nazw do dopasowania — karta 3 (losowa kolejnosc, niezalezna) */
    const mt = document.getElementById('match-table');
    mt.classList.toggle('dense', pool.length > 13);
    document.getElementById('num-table').classList.toggle('dense', pool.length > 13);
    const namesShuffled = shuffleArr(pool);
    mt.innerHTML = namesShuffled.map(cid =>
        `<div class="match-cell"><span>${CON_BY_ID[cid].pl}</span><span class="box"></span></div>`
    ).join('');

    /* klucz */
    const kt = document.getElementById('key-table');
    kt.innerHTML = shuffled.map((cid, i) =>
        `<div class="key-cell"><span class="n">${i + 1}</span> ${CON_BY_ID[cid].pl}</div>`
    ).join('');
}

document.getElementById('regen-btn').onclick = generate;
document.getElementById('print-btn').onclick = () => window.print();
['set-hour', 'set-magcut', 'tier1', 'tier2', 'tier3'].forEach(id => {
    document.getElementById(id).onchange = generate;
});

generate();
