/* نور — prayer times. Standard solar equations, computed on the device, no network. */
(function (root) {
  var D = Math.PI / 180;
  function sind(x) { return Math.sin(x * D); }
  function cosd(x) { return Math.cos(x * D); }
  function tand(x) { return Math.tan(x * D); }
  function acosd(x) { return Math.acos(Math.max(-1, Math.min(1, x))) / D; }
  function asind(x) { return Math.asin(Math.max(-1, Math.min(1, x))) / D; }
  function atan2d(y, x) { return Math.atan2(y, x) / D; }

  /* Julian day at 00:00 UT of a Gregorian date */
  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    var A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  /* sun declination (deg) and equation of time (hours) at a Julian day */
  function sun(jd) {
    var t = jd - 2451545.0;
    var g = 357.529 + 0.98560028 * t;
    var q = 280.459 + 0.98564736 * t;
    var L = q + 1.915 * sind(g) + 0.020 * sind(2 * g);
    var e = 23.439 - 0.00000036 * t;
    var dec = asind(sind(e) * sind(L));
    var ra = atan2d(cosd(e) * sind(L), cosd(L)) / 15;
    ra = ((ra % 24) + 24) % 24;
    var eqt = q / 15 - ra;
    eqt = eqt - 24 * Math.round(eqt / 24);   /* wrap to +/-12 h */
    return { dec: dec, eqt: eqt };
  }
  /* hour angle (hours) for the sun at altitude h */
  function hourAngle(h, lat, dec) {
    var c = (sind(h) - sind(lat) * sind(dec)) / (cosd(lat) * cosd(dec));
    if (c > 1 || c < -1) return NaN;   /* never reaches that altitude */
    return acosd(c) / 15;
  }

  var METHODS = {
    EGYPT:     { ar: 'الهيئة المصرية العامة للمساحة', en: 'Egyptian General Authority', fajr: 19.5, isha: 17.5 },
    MWL:       { ar: 'رابطة العالم الإسلامي', en: 'Muslim World League', fajr: 18, isha: 17 },
    ISNA:      { ar: 'الجمعية الإسلامية لأمريكا الشمالية', en: 'ISNA', fajr: 15, isha: 15 },
    MAKKAH:    { ar: 'جامعة أم القرى، مكة المكرمة', en: 'Umm al-Qura, Makkah', fajr: 18.5, ishaMin: 90 },
    KARACHI:   { ar: 'جامعة العلوم الإسلامية، كراتشي', en: 'University of Karachi', fajr: 18, isha: 18 },
    GULF:      { ar: 'دول الخليج', en: 'Gulf Region', fajr: 19.5, ishaMin: 90 },
    KUWAIT:    { ar: 'الكويت', en: 'Kuwait', fajr: 18, isha: 17.5 },
    QATAR:     { ar: 'قطر', en: 'Qatar', fajr: 18, ishaMin: 90 },
    SINGAPORE: { ar: 'سنغافورة', en: 'Singapore', fajr: 20, isha: 18 },
    TURKEY:    { ar: 'تركيا', en: 'Turkey', fajr: 18, isha: 17 },
    TEHRAN:    { ar: 'طهران', en: 'Tehran', fajr: 17.7, isha: 14, maghrib: 4.5 }
  };

  /* minutes from local midnight, or NaN when the sun never reaches the angle */
  function compute(date, lat, lng, tzHours, method, asrFactor) {
    var m = METHODS[method] || METHODS.EGYPT;
    var jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate());
    var s = sun(jd + 0.5 - lng / 360);       /* local noon */
    var dec = s.dec;
    var noon = 12 + tzHours - lng / 15 - s.eqt;
    var out = { dhuhr: noon * 60 };
    var hs = hourAngle(-0.833, lat, dec);    /* sunrise / sunset */
    out.sunrise = (noon - hs) * 60;
    out.maghrib = (noon + hs) * 60;
    if (m.maghrib) out.maghrib = (noon + hs) * 60 + m.maghrib * 4; /* degrees -> minutes */
    var hf = hourAngle(-m.fajr, lat, dec);
    out.fajr = (noon - hf) * 60;
    if (m.ishaMin) out.isha = out.maghrib + m.ishaMin;
    else { var hi = hourAngle(-m.isha, lat, dec); out.isha = (noon + hi) * 60; }
    var f = asrFactor === 2 ? 2 : 1;
    var a = Math.atan(1 / (f + Math.tan(Math.abs(lat - dec) * D))) / D;
    var ha = hourAngle(a, lat, dec);
    out.asr = (noon + ha) * 60;
    return out;
  }
  root.MK_PRAYER = { METHODS: METHODS, compute: compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MK_PRAYER;
})(typeof window !== 'undefined' ? window : globalThis);
