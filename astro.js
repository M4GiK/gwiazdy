/* ============================================================
   Matematyka astronomiczna — wspolna dla aplikacji i wydruku
   ============================================================ */
'use strict';

function julianDateUTC(date) {
    return date.getTime() / 86400000 + 2440587.5;
}

function gmstDeg(jd) {
    const T = (jd - 2451545.0) / 36525.0;
    let g = 280.46061837 + 360.98564736629 * (jd - 2451545.0)
          + 0.000387933 * T * T - T * T * T / 38710000.0;
    return ((g % 360) + 360) % 360;
}

/* ra, dec, lat, lon w stopniach; zwraca {alt, az} w stopniach, az od N przez E */
function altaz(raDeg, decDeg, jd, latDeg, lonDeg) {
    const rad = Math.PI / 180;
    const lst = ((gmstDeg(jd) + lonDeg) % 360) * rad;
    const ra = raDeg * rad, dec = decDeg * rad, lat = latDeg * rad;
    const ha = lst - ra;
    const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
    const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(lat)) / (Math.cos(alt) * Math.cos(lat));
    let az = Math.acos(Math.max(-1, Math.min(1, cosAz)));
    if (Math.sin(ha) > 0) az = 2 * Math.PI - az;
    return { alt: alt / rad, az: az / rad };
}
