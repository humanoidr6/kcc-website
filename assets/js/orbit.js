(function(root){
  "use strict";
  var TWOPI = Math.PI * 2, DEG = Math.PI / 180;
  var XKE = 0.07436691613317342, RE = 6378.135,
      J2 = 0.001082616, J3 = -0.00000253881, J4 = -0.00000165597, J3OJ2 = J3 / J2;
  var LIGHT = 299792.458, DEEP = TWOPI / 225;

  function wrap(a){ return (a % TWOPI + TWOPI) % TWOPI; }

  function parseTLE(l1, l2){
    var yy = +l1.substring(18, 20), doy = +l1.substring(20, 32);
    var year = yy < 57 ? 2000 + yy : 1900 + yy;
    var sign = l1.charAt(53) === "-" ? -1 : 1;
    var bstar = sign * +("0." + l1.substring(54, 59).trim()) * Math.pow(10, +l1.substring(59, 61));
    return {
      epochMs: Date.UTC(year, 0, 1) + (doy - 1) * 86400000,
      bstar: bstar,
      inclo: +l2.substring(8, 16) * DEG,
      nodeo: +l2.substring(17, 25) * DEG,
      ecco: +("0." + l2.substring(26, 33).trim()),
      argpo: +l2.substring(34, 42) * DEG,
      mo: +l2.substring(43, 51) * DEG,
      no: +l2.substring(52, 63) * TWOPI / 1440
    };
  }

  function init(el){
    if (!(el.no > DEEP) || !(el.ecco >= 0 && el.ecco < 1)) return null;
    var s = {epochMs: el.epochMs, bstar: el.bstar, ecco: el.ecco, inclo: el.inclo,
             nodeo: el.nodeo, argpo: el.argpo, mo: el.mo};
    var eccsq = el.ecco * el.ecco, omeosq = 1 - eccsq, rteosq = Math.sqrt(omeosq);
    var cosio = Math.cos(el.inclo), cosio2 = cosio * cosio, sinio = Math.sin(el.inclo);
    var ak = Math.pow(XKE / el.no, 2 / 3);
    var d1 = 0.75 * J2 * (3 * cosio2 - 1) / (rteosq * omeosq);
    var del_ = d1 / (ak * ak);
    var adel = ak * (1 - del_ * del_ - del_ * (1 / 3 + 134 * del_ * del_ / 81));
    del_ = d1 / (adel * adel);
    s.no = el.no / (1 + del_);
    if (!(s.no > DEEP)) return null;
    var ao = Math.pow(XKE / s.no, 2 / 3);
    var po = ao * omeosq, con42 = 1 - 5 * cosio2, con41 = -con42 - 2 * cosio2;
    var posq = po * po, rp = ao * (1 - el.ecco);

    s.isimp = rp < 220 / RE + 1 ? 1 : 0;
    var sfour = 78 / RE + 1, qzms24 = Math.pow(42 / RE, 4);
    var perige = (rp - 1) * RE;
    if (perige < 156){
      sfour = perige < 98 ? 20 : perige - 78;
      qzms24 = Math.pow((120 - sfour) / RE, 4);
      sfour = sfour / RE + 1;
    }
    var pinvsq = 1 / posq, tsi = 1 / (ao - sfour);
    s.eta = ao * el.ecco * tsi;
    var etasq = s.eta * s.eta, eeta = el.ecco * s.eta, psisq = Math.abs(1 - etasq);
    var coef = qzms24 * Math.pow(tsi, 4), coef1 = coef / Math.pow(psisq, 3.5);
    var cc2 = coef1 * s.no * (ao * (1 + 1.5 * etasq + eeta * (4 + etasq)) +
              0.375 * J2 * tsi / psisq * con41 * (8 + 3 * etasq * (8 + etasq)));
    s.cc1 = el.bstar * cc2;
    var cc3 = el.ecco > 1e-4 ? -2 * coef * tsi * J3OJ2 * s.no * sinio / el.ecco : 0;
    s.x1mth2 = 1 - cosio2;
    s.cc4 = 2 * s.no * coef1 * ao * omeosq * (s.eta * (2 + 0.5 * etasq) +
            el.ecco * (0.5 + 2 * etasq) - J2 * tsi / (ao * psisq) *
            (-3 * con41 * (1 - 2 * eeta + etasq * (1.5 - 0.5 * eeta)) +
             0.75 * s.x1mth2 * (2 * etasq - eeta * (1 + etasq)) * Math.cos(2 * el.argpo)));
    s.cc5 = 2 * coef1 * ao * omeosq * (1 + 2.75 * (etasq + eeta) + eeta * etasq);
    var cosio4 = cosio2 * cosio2;
    var temp1 = 1.5 * J2 * pinvsq * s.no, temp2 = 0.5 * temp1 * J2 * pinvsq,
        temp3 = -0.46875 * J4 * pinvsq * pinvsq * s.no;
    s.mdot = s.no + 0.5 * temp1 * rteosq * con41 +
             0.0625 * temp2 * rteosq * (13 - 78 * cosio2 + 137 * cosio4);
    s.argpdot = -0.5 * temp1 * con42 + 0.0625 * temp2 * (7 - 114 * cosio2 + 395 * cosio4) +
                temp3 * (3 - 36 * cosio2 + 49 * cosio4);
    var xhdot1 = -temp1 * cosio;
    s.nodedot = xhdot1 + (0.5 * temp2 * (4 - 19 * cosio2) + 2 * temp3 * (3 - 7 * cosio2)) * cosio;
    s.omgcof = el.bstar * cc3 * Math.cos(el.argpo);
    s.xmcof = el.ecco > 1e-4 ? -2 / 3 * coef * el.bstar / eeta : 0;
    s.nodecf = 3.5 * omeosq * xhdot1 * s.cc1;
    s.t2cof = 1.5 * s.cc1;
    var below = Math.abs(cosio + 1) > 1.5e-12 ? 1 + cosio : 1.5e-12;
    s.xlcof = -0.25 * J3OJ2 * sinio * (3 + 5 * cosio) / below;
    s.aycof = -0.5 * J3OJ2 * sinio;
    s.delmo = Math.pow(1 + s.eta * Math.cos(el.mo), 3);
    s.sinmao = Math.sin(el.mo);
    s.x7thm1 = 7 * cosio2 - 1;
    if (!s.isimp){
      var cc1sq = s.cc1 * s.cc1;
      s.d2 = 4 * ao * tsi * cc1sq;
      var temp = s.d2 * tsi * s.cc1 / 3;
      s.d3 = (17 * ao + sfour) * temp;
      s.d4 = 0.5 * temp * ao * tsi * (221 * ao + 31 * sfour) * s.cc1;
      s.t3cof = s.d2 + 2 * cc1sq;
      s.t4cof = 0.25 * (3 * s.d3 + s.cc1 * (12 * s.d2 + 10 * cc1sq));
      s.t5cof = 0.2 * (3 * s.d4 + 12 * s.cc1 * s.d3 + 6 * s.d2 * s.d2 +
                15 * cc1sq * (2 * s.d2 + cc1sq));
    }
    return s;
  }

  function propagate(s, t){
    var mdf = s.mo + s.mdot * t,
        argpdf = s.argpo + s.argpdot * t,
        nodedf = s.nodeo + s.nodedot * t;
    var argpm = argpdf, mm = mdf, t2 = t * t;
    var nodem = nodedf + s.nodecf * t2;
    var tempa = 1 - s.cc1 * t, tempe = s.bstar * s.cc4 * t, templ = s.t2cof * t2;
    if (!s.isimp){
      var delomg = s.omgcof * t, dmt = 1 + s.eta * Math.cos(mdf);
      var delm = s.xmcof * (dmt * dmt * dmt - s.delmo);
      var tf = delomg + delm;
      mm = mdf + tf; argpm = argpdf - tf;
      var t3 = t2 * t, t4 = t3 * t;
      tempa -= s.d2 * t2 + s.d3 * t3 + s.d4 * t4;
      tempe += s.bstar * s.cc5 * (Math.sin(mm) - s.sinmao);
      templ += s.t3cof * t3 + t4 * (s.t4cof + t * s.t5cof);
    }
    var am = Math.pow(XKE / s.no, 2 / 3) * tempa * tempa;
    var nm = XKE / Math.pow(am, 1.5);
    var em = s.ecco - tempe;
    if (!(em < 1 && em >= -0.001 && am >= 0.95 && nm > 0)) return null;
    if (em < 1e-6) em = 1e-6;
    mm += s.no * templ;
    var xlm = mm + argpm + nodem;
    nodem = wrap(nodem);
    argpm = wrap(argpm);
    mm = wrap(wrap(xlm) - argpm - nodem);

    var sinip = Math.sin(s.inclo), cosip = Math.cos(s.inclo);
    var axnl = em * Math.cos(argpm);
    var tp = 1 / (am * (1 - em * em));
    var aynl = em * Math.sin(argpm) + tp * s.aycof;
    var xl = mm + argpm + nodem + tp * s.xlcof * axnl;

    var u = wrap(xl - nodem);
    var eo1 = u, tem5 = 9999.9, ktr = 1, sineo1 = 0, coseo1 = 1;
    while (Math.abs(tem5) >= 1e-12 && ktr <= 10){
      sineo1 = Math.sin(eo1); coseo1 = Math.cos(eo1);
      tem5 = 1 - coseo1 * axnl - sineo1 * aynl;
      tem5 = (u - aynl * coseo1 + axnl * sineo1 - eo1) / tem5;
      if (Math.abs(tem5) >= 0.95) tem5 = tem5 > 0 ? 0.95 : -0.95;
      eo1 += tem5; ktr++;
    }
    var ecose = axnl * coseo1 + aynl * sineo1,
        esine = axnl * sineo1 - aynl * coseo1,
        el2 = axnl * axnl + aynl * aynl;
    var pl = am * (1 - el2);
    if (pl < 0) return null;
    var rl = am * (1 - ecose);
    var betal = Math.sqrt(1 - el2);
    var tq = esine / (1 + betal);
    var sinu = am / rl * (sineo1 - aynl - axnl * tq);
    var cosu = am / rl * (coseo1 - axnl + aynl * tq);
    var su = Math.atan2(sinu, cosu);
    var sin2u = 2 * cosu * sinu, cos2u = 1 - 2 * sinu * sinu;
    var tp1 = 1 / pl, tj1 = 0.5 * J2 * tp1, tj2 = tj1 * tp1;
    var mrt = rl * (1 - 1.5 * tj2 * betal * (3 * cosip * cosip - 1)) +
              0.5 * tj1 * s.x1mth2 * cos2u;
    if (mrt < 1) return null;
    su -= 0.25 * tj2 * s.x7thm1 * sin2u;
    var xnode = nodem + 1.5 * tj2 * cosip * sin2u;
    var xinc = s.inclo + 1.5 * tj2 * cosip * sinip * cos2u;
    var sinsu = Math.sin(su), cossu = Math.cos(su),
        snod = Math.sin(xnode), cnod = Math.cos(xnode),
        sini = Math.sin(xinc), cosi = Math.cos(xinc);
    var ux = -snod * cosi * sinsu + cnod * cossu,
        uy = cnod * cosi * sinsu + snod * cossu,
        uz = sini * sinsu;
    return [mrt * ux * RE, mrt * uy * RE, mrt * uz * RE];
  }

  function gstime(ms){
    var jd = ms / 86400000 + 2440587.5, tut1 = (jd - 2451545) / 36525;
    var g = -6.2e-6 * tut1 * tut1 * tut1 + 0.093104 * tut1 * tut1 +
            (876600 * 3600 + 8640184.812866) * tut1 + 67310.54841;
    return wrap(g * DEG / 240);
  }

  function station(latDeg, lonDeg, altKm){
    var lat = latDeg * DEG, lon = lonDeg * DEG;
    var a = 6378.137, e2 = 0.00669437999014;
    var sl = Math.sin(lat), cl = Math.cos(lat);
    var n = a / Math.sqrt(1 - e2 * sl * sl);
    return {x: (n + altKm) * cl * Math.cos(lon),
            y: (n + altKm) * cl * Math.sin(lon),
            z: (n * (1 - e2) + altKm) * sl,
            sl: sl, cl: cl, slon: Math.sin(lon), clon: Math.cos(lon)};
  }

  function look(s, site, ms){
    var r = propagate(s, (ms - s.epochMs) / 60000);
    if (!r) return null;
    var g = gstime(ms), cg = Math.cos(g), sg = Math.sin(g);
    var dx = cg * r[0] + sg * r[1] - site.x,
        dy = -sg * r[0] + cg * r[1] - site.y,
        dz = r[2] - site.z;
    var south = site.sl * site.clon * dx + site.sl * site.slon * dy - site.cl * dz,
        east = -site.slon * dx + site.clon * dy,
        up = site.cl * site.clon * dx + site.cl * site.slon * dy + site.sl * dz;
    var range = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var az = Math.atan2(east, -south) / DEG;
    return {az: az < 0 ? az + 360 : az, el: Math.asin(up / range) / DEG, range: range};
  }

  function rangeRate(s, site, ms){
    var a = look(s, site, ms - 500), b = look(s, site, ms + 500);
    return a && b ? b.range - a.range : 0;
  }

  function received(hz, kmPerSec){ return hz * (1 - kmPerSec / LIGHT); }

  function crossing(s, site, lo, hi, rising){
    for (var i = 0; i < 18; i++){
      var mid = (lo + hi) / 2, e = look(s, site, mid);
      if (!e) return mid;
      if ((e.el > 0) === rising) hi = mid; else lo = mid;
    }
    return (lo + hi) / 2;
  }

  function measure(s, site, aos, los){
    var top = -90, at = aos, n = 60, i, e;
    for (i = 0; i <= n; i++){
      e = look(s, site, aos + (los - aos) * i / n);
      if (e && e.el > top){ top = e.el; at = aos + (los - aos) * i / n; }
    }
    var w = (los - aos) / n, lo = at - w, hi = at + w;
    for (i = 0; i < 24; i++){
      var m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618;
      var e1 = look(s, site, m1), e2 = look(s, site, m2);
      if (!e1 || !e2) break;
      if (e1.el > e2.el){ hi = m2; if (e1.el > top) top = e1.el; }
      else { lo = m1; if (e2.el > top) top = e2.el; }
    }
    var a = look(s, site, aos), b = look(s, site, los);
    return {aos: aos, los: los, maxEl: top, azRise: a ? a.az : 0, azSet: b ? b.az : 0};
  }

  function passes(s, site, from, hours, step){
    var out = [], end = from + hours * 3600000, first = look(s, site, from);
    step = step || 30000;
    if (!first) return out;
    var up = first.el > 0, aos = from;
    for (var t = from + step; t <= end + step; t += step){
      var cur = look(s, site, t);
      if (!cur) break;
      if (!up && cur.el > 0){
        aos = crossing(s, site, t - step, t, true); up = true;
      } else if (up && cur.el <= 0){
        out.push(measure(s, site, aos, crossing(s, site, t - step, t, false)));
        up = false;
      }
    }
    return out;
  }

  function nextRise(s, site, from, minutes){
    var step = 30000, end = from + minutes * 60000, was = look(s, site, from);
    for (var t = from + step; was && t <= end; t += step){
      var cur = look(s, site, t);
      if (!cur) return 0;
      if (was.el <= 0 && cur.el > 0) return crossing(s, site, t - step, t, true);
      was = cur;
    }
    return 0;
  }

  function sets(s, site, from){
    var step = 30000;
    for (var t = from + step, i = 0; i < 480; i++, t += step){
      var cur = look(s, site, t);
      if (!cur) return 0;
      if (cur.el <= 0) return crossing(s, site, t - step, t, false);
    }
    return 0;
  }

  root.KCCOrbit = {parseTLE: parseTLE, init: init, propagate: propagate, station: station,
                   look: look, rangeRate: rangeRate, received: received, passes: passes,
                   nextRise: nextRise, sets: sets};
})(typeof window !== "undefined" ? window : globalThis);
