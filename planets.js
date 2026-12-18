/* ============================================================
   Pozycje planet — uproszczona teoria keplerowska
   (P. Schlyter, stjarnhimlen.se/comp/ppcomp.html, dokl. ~1-2')
   Uwaga: elementy "Earth" opisuja orbite Slonca widziana z Ziemi
   (geocentrycznie). Wektor Ziemi heliocentrycznie = minus wektor
   Slonca geocentrycznie, wiec pozycja planety geocentrycznie
   = helio planety + geo Slonca.
   ============================================================ */
'use strict';

var PLANET_ELEMENTS = {
    Mercury: { N: [48.3313, 3.24587e-5], i: [7.0047, 5.00e-8], w: [29.1241, 1.01444e-5], a: 0.387098, e: [0.205635, 5.59e-10], M: [168.6562, 4.0923344368] },
    Venus:   { N: [76.6799, 2.46590e-5], i: [3.3946, 2.75e-8], w: [54.8910, 1.38374e-5], a: 0.723330, e: [0.006773, -1.302e-9], M: [48.0052, 1.6021302244] },
    Earth:   { N: [0, 0], i: [0, 0], w: [282.9404, 4.70935e-5], a: 1.000000, e: [0.016709, -1.151e-9], M: [356.0470, 0.9856002585] },
    Mars:    { N: [49.5574, 2.11081e-5], i: [1.8497, -1.78e-8], w: [286.5016, 2.92961e-5], a: 1.523688, e: [0.093405, 2.516e-9], M: [18.6021, 0.5240207766] },
    Jupiter: { N: [100.4542, 2.76854e-5], i: [1.3030, -1.557e-7], w: [273.8777, 1.64505e-5], a: 5.20256, e: [0.048498, 4.469e-9], M: [19.8950, 0.0830853001] },
    Saturn:  { N: [113.6634, 2.38980e-5], i: [2.4886, -1.081e-7], w: [339.3939, 2.97661e-5], a: 9.55475, e: [0.055546, -9.499e-9], M: [316.9670, 0.0334442282] },
};

var PLANET_PL = {
    Mercury: 'Merkury', Venus: 'Wenus', Mars: 'Mars',
    Jupiter: 'Jowisz', Saturn: 'Saturn',
};

function pDeg(x) { return ((x % 360) + 360) % 360; }
function pRad(x) { return x * Math.PI / 180; }

function solveKepler(M, e) {
    var Mrad = pRad(pDeg(M));
    var E = e < 0.8 ? Mrad : Math.PI;
    for (var it = 0; it < 30; it++) {
        var f = E - e * Math.sin(E) - Mrad;
        var fp = 1 - e * Math.cos(E);
        var dE = f / fp;
        E -= dE;
        if (Math.abs(dE) < 1e-10) break;
    }
    return E;
}

/* wspolrzedne ekliptyczne [AU] wzgledem centralnego ciala + odleglosc r */
function helioCoords(el, d) {
    var N = pDeg(el.N[0] + el.N[1] * d);
    var i = el.i[0] + el.i[1] * d;
    var w = el.w[0] + el.w[1] * d;
    var a = el.a;
    var e = el.e[0] + el.e[1] * d;
    var M = el.M[0] + el.M[1] * d;
    var E = solveKepler(M, e);
    var xv = a * (Math.cos(E) - e);
    var yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    var v = Math.atan2(yv, xv) * 180 / Math.PI;
    var r = Math.sqrt(xv * xv + yv * yv);
    var vw = pRad(v + w), Nr = pRad(N), ir = pRad(i);
    var xh = r * (Math.cos(Nr) * Math.cos(vw) - Math.sin(Nr) * Math.sin(vw) * Math.cos(ir));
    var yh = r * (Math.sin(Nr) * Math.cos(vw) + Math.cos(Nr) * Math.sin(vw) * Math.cos(ir));
    var zh = r * (Math.sin(vw) * Math.sin(ir));
    return { x: xh, y: yh, z: zh, r: r };
}

/* glowna funkcja: jd -> pozycje planet {ra, dec, mag, dist, pl, id} */
function planetPositions(jd) {
    var d = jd - 2451543.5;
    var sun = helioCoords(PLANET_ELEMENTS.Earth, d);  /* Slonce geocentrycznie */

    var Mj = pDeg(PLANET_ELEMENTS.Jupiter.M[0] + PLANET_ELEMENTS.Jupiter.M[1] * d);
    var Ms = pDeg(PLANET_ELEMENTS.Saturn.M[0] + PLANET_ELEMENTS.Saturn.M[1] * d);

    var out = [];
    ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].forEach(function (name) {
        var el = PLANET_ELEMENTS[name];
        var h = helioCoords(el, d);

        /* poprawki perturbacyjne (Schlyter) */
        var dlon = 0;
        if (name === 'Jupiter') {
            dlon = -0.332 * Math.sin(pRad(2 * Mj - 5 * Ms - 67.6))
                 - 0.056 * Math.sin(pRad(2 * Mj - 2 * Ms + 21))
                 + 0.042 * Math.sin(pRad(3 * Mj - 5 * Ms + 21))
                 - 0.036 * Math.sin(pRad(Mj - 2 * Ms))
                 + 0.022 * Math.cos(pRad(Mj - Ms))
                 + 0.023 * Math.sin(pRad(2 * Mj - 3 * Ms + 52))
                 - 0.016 * Math.sin(pRad(Mj - 5 * Ms - 69));
        } else if (name === 'Saturn') {
            dlon = 0.812 * Math.sin(pRad(2 * Mj - 5 * Ms - 67.6))
                 - 0.229 * Math.cos(pRad(2 * Mj - 4 * Ms - 2))
                 + 0.119 * Math.sin(pRad(Mj - 2 * Ms - 3))
                 + 0.046 * Math.sin(pRad(2 * Mj - 6 * Ms - 69))
                 + 0.014 * Math.sin(pRad(Mj - 3 * Ms + 32));
        }
        if (dlon) {
            var lon = Math.atan2(h.y, h.x) + pRad(dlon);
            var lat = Math.atan2(h.z, Math.sqrt(h.x * h.x + h.y * h.y));
            h.x = h.r * Math.cos(lat) * Math.cos(lon);
            h.y = h.r * Math.cos(lat) * Math.sin(lon);
            h.z = h.r * Math.sin(lat);
        }

        /* geocentryczne ekliptyczne: planet_helio + sun_geo */
        var xg = h.x + sun.x, yg = h.y + sun.y, zg = h.z + sun.z;
        var R = Math.sqrt(xg * xg + yg * yg + zg * zg);

        /* rownonikowe */
        var ecl = pRad(23.4393 - 3.563e-7 * d);
        var xe = xg;
        var ye = yg * Math.cos(ecl) - zg * Math.sin(ecl);
        var ze = yg * Math.sin(ecl) + zg * Math.cos(ecl);
        var ra = pDeg(Math.atan2(ye, xe) * 180 / Math.PI);
        var dec = Math.atan2(ze, Math.sqrt(xe * xe + ye * ye)) * 180 / Math.PI;

        /* kat fazowy: planeta->Slonce vs planeta->Ziemia */
        var toSun = { x: -h.x, y: -h.y, z: -h.z };
        var toEarth = { x: -(h.x + sun.x), y: -(h.y + sun.y), z: -(h.z + sun.z) };
        var ns = Math.sqrt(toSun.x * toSun.x + toSun.y * toSun.y + toSun.z * toSun.z);
        var ne = Math.sqrt(toEarth.x * toEarth.x + toEarth.y * toEarth.y + toEarth.z * toEarth.z);
        var cosFV = (toSun.x * toEarth.x + toSun.y * toEarth.y + toEarth.z * toEarth.z) / (ns * ne);
        var FV = Math.acos(Math.max(-1, Math.min(1, cosFV))) * 180 / Math.PI;

        var mag;
        var logrR = 5 * Math.log10(h.r * R);
        if (name === 'Mercury') mag = -0.36 + logrR + 0.027 * FV + 1.5e-13 * Math.pow(FV, 6);
        else if (name === 'Venus') mag = -4.34 + logrR + 0.013 * FV + 4.2e-7 * Math.pow(FV, 3);
        else if (name === 'Mars') mag = -1.51 + logrR + 0.016 * FV;
        else if (name === 'Jupiter') mag = -9.25 + logrR + 0.014 * FV;
        else mag = -9.0 + logrR + 0.044 * FV;

        out.push({ id: name, pl: PLANET_PL[name], ra: ra, dec: dec, mag: mag, dist: R });
    });
    return out;
}

/* pozycja Slonca (do testow i ewentualnie do wyswietlania) */
function sunPosition(jd) {
    var d = jd - 2451543.5;
    var sunv = helioCoords(PLANET_ELEMENTS.Earth, d);
    var xg = sunv.x, yg = sunv.y, zg = sunv.z;
    var ecl = pRad(23.4393 - 3.563e-7 * d);
    var ye = yg * Math.cos(ecl) - zg * Math.sin(ecl);
    var ze = yg * Math.sin(ecl) + zg * Math.cos(ecl);
    return {
        ra: pDeg(Math.atan2(ye, xg) * 180 / Math.PI),
        dec: Math.atan2(ze, Math.sqrt(xg * xg + ye * ye)) * 180 / Math.PI,
    };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { planetPositions, sunPosition };
}
