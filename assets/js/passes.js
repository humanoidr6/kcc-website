(function(){
  "use strict";
  var O = window.KCCOrbit;
  function $(id){ return document.getElementById(id); }
  var section = $("passes"), status = $("passes-status"), sky = $("sky");
  if (!O || !section || !status || !sky) return;

  var SITE = O.station(30.77, 76.57, 0.31);
  var FEEDS = [
    "https://raw.githubusercontent.com/humanoidr6/kcc-website/live-data/overhead.json",
    "https://api.github.com/repos/humanoidr6/kcc-website/contents/overhead.json?ref=live-data"
  ];
  var WATCH = [25544, 57166, 59051, 27607, 61781, 39086, 54361, 65053, 43719];
  var STORE = "kcc.overhead.v1";
  var MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, TOO_OLD = 14 * DAY, MAX_DRAG = 0.01;
  var SECOND_TRY = 4000, GIVE_UP = 12000;
  var PASS_HOURS = 24, PASS_MIN_EL = 10, PASS_ROWS = 8, LIST_ROWS = 10, SEARCH_MIN = 45;
  var NS = "http://www.w3.org/2000/svg";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var feed = null, sats = [], next = null, soon = [];
  var picked = 0, peeked = 0, shown = 0, showAll = false, sorted = 0, over = false, visible = true;
  var rows = $("sky-rows"), pick = $("sky-pick"), map = $("sky-map"), list = $("sky-list");
  var more = document.createElement("button");
  more.type = "button";
  more.className = "sky-more";
  more.hidden = true;
  list.appendChild(more);

  var dayFmt = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", weekday: "short"});
  var dateFmt = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata", day: "numeric", month: "short",
                  hour: "2-digit", minute: "2-digit", hour12: false});
  var clockFmt = new Intl.DateTimeFormat("en-GB", {timeZone: "Asia/Kolkata",
                   hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false});
  var lands = null;
  try { lands = new Intl.DisplayNames(["en"], {type: "region"}); } catch (e) {}

  var SHORT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  var LONG = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  function eighth(az){ return Math.round(az / 45) % 8; }
  function two(n){ return n < 10 ? "0" + n : "" + n; }
  function span(ms){
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600);
    return (h ? two(h) + ":" : "") + two(Math.floor(s / 60) % 60) + ":" + two(s % 60);
  }
  function ago(ms){
    if (ms < 90 * MINUTE) return Math.max(1, Math.round(ms / MINUTE)) + " min ago";
    if (ms < 36 * HOUR) return Math.round(ms / HOUR) + " h ago";
    return Math.round(ms / DAY) + " days ago";
  }
  function mhz(hz){ return (hz / 1e6).toFixed(4); }
  function country(codes){
    return (codes || "").split(",").filter(Boolean).map(function(c){
      try { return lands ? lands.of(c) : c; } catch (e) { return c; }
    }).join(", ");
  }
  function say(node, text){ if (node.textContent !== text) node.textContent = text; }
  function make(tag, cls, text){
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function draw(tag, attrs, into){
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (into) into.appendChild(n);
    return n;
  }
  function link(href, text){
    var a = make("a", "", text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  function recording(g){ return link("https://network.satnogs.org/observations/" + (+g.obs) + "/", ""); }
  function freshen(a, lead, g, name, now){
    var text = lead + ago(now - g.heard);
    if (a.textContent === text) return;
    a.textContent = text;
    a.setAttribute("aria-label", text + ", open the SatNOGS recording of " + name);
  }

  function usable(d){
    return d && d.v === 1 && Array.isArray(d.sats) && d.sats.length > 0 &&
           Date.now() - d.made * 1000 < TOO_OLD;
  }
  function pull(url){
    var stop = "AbortController" in window ? new AbortController() : null;
    var timer = setTimeout(function(){ if (stop) stop.abort(); }, GIVE_UP);
    var ask = {headers: {Accept: "application/vnd.github.raw+json"}};
    if (stop) ask.signal = stop.signal;
    function done(){ clearTimeout(timer); }
    return fetch(url, ask).then(function(r){
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(function(d){
      done();
      if (!usable(d)) throw new Error("old feed");
      return d;
    }, function(e){ done(); throw e; });
  }
  function saved(){
    try {
      var d = JSON.parse(localStorage.getItem(STORE));
      return usable(d) ? d : null;
    } catch (e) { return null; }
  }
  function pullAny(){
    return new Promise(function(good, bad){
      var asked = 0, failed = 0, later = setTimeout(ask, SECOND_TRY);
      function ask(){
        if (asked === FEEDS.length) return;
        pull(FEEDS[asked++]).then(function(d){
          clearTimeout(later);
          good(d);
        }, function(e){
          if (++failed === FEEDS.length) bad(e);
          else ask();
        });
      }
      ask();
    });
  }
  function load(){
    return pullAny().then(function(d){
      try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) {}
      return d;
    }, function(e){
      var d = saved();
      if (!d) throw e;
      return d;
    });
  }

  function falling(line, age){
    var days = age / DAY;
    return Math.abs(parseFloat(line.slice(33, 43))) * days * days > MAX_DRAG;
  }
  function unpack(d){
    var now = Date.now(), out = [];
    d.sats.forEach(function(x){
      var el = O.parseTLE(x.l1, x.l2), age = now - el.epochMs;
      if (Math.abs(age) > TOO_OLD || falling(x.l1, age)) return;
      var orb = O.init(el);
      if (!orb) return;
      out.push({id: x.id, name: x.name, also: x.also, land: country(x.land), orb: orb, up: false, set: 0,
        sigs: x.sigs.map(function(g){
          return {hz: g[0], kind: g[1], mode: g[2], heard: g[3] * 1000, obs: g[4]};
        })});
    });
    if (!out.length) throw new Error("no orbits");
    return out;
  }
  function byId(id){
    for (var i = 0; i < sats.length; i++) if (sats[i].id === id) return sats[i];
    return null;
  }
  function drop(s){
    if (s.row){ s.row.remove(); s.row = null; }
    if (s.dot){ s.dot.remove(); s.dot = null; }
  }

  function describe(g){ return g.mode ? g.kind + ", " + g.mode : g.kind; }
  function choose(id){ picked = picked === id ? 0 : id; tick(); }

  function addRow(s){
    var tr = make("tr"), name = make("td", "sat"), b = make("button", "sky-name", s.name);
    b.type = "button";
    b.addEventListener("click", function(e){ e.stopPropagation(); choose(s.id); });
    name.appendChild(b);
    name.appendChild(make("span", "role", describe(s.sigs[0])));
    tr.appendChild(name);
    s.cTune = tr.appendChild(make("td", "r tune"));
    s.cEl = tr.appendChild(make("td", "r el"));
    s.cSet = tr.appendChild(make("td", "r"));
    s.cHeard = tr.appendChild(make("td", "r sky-heard"));
    s.heard = s.cHeard.appendChild(recording(s.sigs[0]));
    tr.addEventListener("click", function(e){ if (!e.target.closest("a")) choose(s.id); });
    tr.addEventListener("pointerenter", function(e){ if (e.pointerType === "mouse"){ peeked = s.id; tick(); } });
    tr.addEventListener("pointerleave", function(){ if (peeked === s.id){ peeked = 0; tick(); } });
    s.btn = b;
    s.row = tr;
  }

  var size = 0, mid = 0, radius = 0, marks = [], trackLine = null, trackEnd = null, dots = null;
  function frame(){
    var w = Math.round(map.clientWidth);
    if (!w || w === size) return;
    size = w; mid = w / 2; radius = mid - 22;
    map.setAttribute("viewBox", "0 0 " + w + " " + w);
    map.textContent = "";
    marks = [[mid - 5, mid - 5, mid + 5, mid + 5, 0]];
    var base = draw("g", {}, map);
    [0, 30, 60].forEach(function(el){
      draw("circle", {cx: mid, cy: mid, r: radius * (90 - el) / 90, "class": el ? "ring" : "rim"}, base);
      if (!el) return;
      var y = mid + radius * (90 - el) / 90 - 4;
      draw("text", {x: mid + 4, y: y, "class": "tick"}, base).textContent = el + "°";
      marks.push([mid + 3, y - 9, mid + 24, y + 2, 0]);
    });
    draw("path", {d: "M" + mid + " " + (mid - radius) + "V" + (mid + radius) +
                     "M" + (mid - radius) + " " + mid + "H" + (mid + radius), "class": "ring"}, base);
    [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(function(c){
      var x = mid + c[1] * (radius + 12), y = mid + c[2] * (radius + 12) + 4;
      draw("text", {x: x, y: y, "class": "wind"}, base).textContent = c[0];
      marks.push([x - 5, y - 10, x + 5, y + 2, 0]);
    });
    draw("rect", {x: mid - 3.5, y: mid - 3.5, width: 7, height: 7, "class": "campus",
                  transform: "rotate(45 " + mid + " " + mid + ")"}, base);
    trackLine = draw("polyline", {"class": "track"}, map);
    trackEnd = draw("circle", {r: 3.5, "class": "track-end"}, map);
    dots = draw("g", {}, map);
    sats.forEach(function(s){ s.dot = null; });
  }
  function spot(k){
    var r = radius * (90 - k.el) / 90, a = k.az * Math.PI / 180;
    return [mid + r * Math.sin(a), mid - r * Math.cos(a)];
  }
  function points(s, from, to, count){
    var out = [];
    for (var i = 0; i <= count; i++){
      var k = O.look(s.orb, SITE, from + (to - from) * i / count);
      if (k && k.el >= 0) out.push(spot(k).map(function(v){ return v.toFixed(1); }).join(","));
    }
    return out;
  }
  function addDot(s){
    var g = draw("g", {"class": "dot"});
    s.tail = draw("polyline", {"class": "tail"}, g);
    s.hit = draw("circle", {r: 14, "class": "hit"}, g);
    s.mark = draw("circle", {r: 4.5, "class": "mark"}, g);
    s.tag = draw("text", {"class": "tag"}, g);
    s.tag.textContent = s.name.replace(/\s*\(.*\)$/, "") || s.name;
    g.addEventListener("click", function(){ choose(s.id); });
    g.addEventListener("pointerenter", function(e){ if (e.pointerType === "mouse"){ peeked = s.id; tick(); } });
    g.addEventListener("pointerleave", function(){ if (peeked === s.id){ peeked = 0; tick(); } });
    s.dot = g;
    s.side = 0;
  }

  function hits(a, b){ return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }
  function label(up, focus){
    var taken = marks.concat(up.map(function(s){
      return [s.xy[0] - 6, s.xy[1] - 6, s.xy[0] + 6, s.xy[1] + 6, s.id];
    }));
    var queue = up.slice().sort(function(a, b){ return (b === focus) - (a === focus) || b.el - a.el; });
    queue.forEach(function(s){
      var w = s.tag.textContent.length * 6.1 + 2, x = s.xy[0], y = s.xy[1];
      var sides = [[x + 9, y - 6], [x - 9 - w, y - 6], [x - w / 2, y - 21], [x - w / 2, y + 9]];
      var order = [s.side, 0, 1, 2, 3], found = -1;
      for (var i = 0; i < order.length && found < 0; i++){
        var p = sides[order[i]], bx = [p[0], p[1], p[0] + w, p[1] + 12];
        if (bx[0] < 1 || bx[2] > size - 1 || bx[1] < 1 || bx[3] > size - 1) continue;
        if (!taken.some(function(t){ return t[4] !== s.id && hits(bx, t); })) found = order[i];
      }
      if (found < 0 && s === focus) found = x > mid ? 1 : 0;
      s.tag.style.display = found < 0 ? "none" : "";
      if (found < 0) return;
      s.side = found;
      var at = sides[found];
      s.tag.setAttribute("x", Math.max(2, Math.min(size - w, at[0])).toFixed(1));
      s.tag.setAttribute("y", (at[1] + 9.5).toFixed(1));
      taken.push([at[0], at[1], at[0] + w, at[1] + 12, s.id]);
    });
  }

  function paint(up, focus, now){
    frame();
    if (!size) return;
    up.forEach(function(s){
      if (!s.dot) addDot(s);
      if (s.dot.parentNode !== dots) dots.appendChild(s.dot);
      s.xy = spot(s);
      [s.hit, s.mark].forEach(function(c){
        c.setAttribute("cx", s.xy[0].toFixed(1));
        c.setAttribute("cy", s.xy[1].toFixed(1));
      });
      s.mark.setAttribute("r", s === focus ? 6 : 4.5);
      s.dot.setAttribute("class", s === focus ? "dot on" : "dot");
      s.tail.setAttribute("points", points(s, now - MINUTE, now, 4).join(" "));
    });
    label(up, focus);
    if (focus){
      if (dots.lastChild !== focus.dot) dots.appendChild(focus.dot);
      var line = points(focus, now, focus.set - 500, 40), end = line.length ? line[line.length - 1].split(",") : null;
      trackLine.setAttribute("points", line.join(" "));
      if (end){ trackEnd.setAttribute("cx", end[0]); trackEnd.setAttribute("cy", end[1]); }
    }
    trackLine.style.display = trackEnd.style.display = focus ? "" : "none";
  }

  function tuned(g, rate){ return mhz(O.received(g.hz, rate)); }

  function detail(s, now){
    pick.hidden = !s;
    if (!s){ shown = 0; return; }
    if (shown !== s.id){
      shown = s.id;
      pick.textContent = "";
      var head = pick.appendChild(make("p", "sky-pick-name", s.also ? s.name + " / " + s.also : s.name));
      if (s.land) head.appendChild(make("span", "", s.land));
      s.pWhere = pick.appendChild(make("p", "sky-pick-where"));
      var ul = pick.appendChild(make("ul", "sky-sigs"));
      s.sigs.forEach(function(g){
        var li = ul.appendChild(make("li"));
        g.out = li.appendChild(make("b"));
        li.appendChild(make("span", "", describe(g)));
        g.link = li.appendChild(recording(g));
      });
    }
    say(s.pWhere, Math.round(s.el) + "° up in the " + LONG[eighth(s.az)] + ", " +
        Math.round(s.range).toLocaleString("en-IN") + " km away, sets in " + span(s.set - now));
    s.sigs.forEach(function(g){
      say(g.out, tuned(g, s.rate) + " MHz");
      freshen(g.link, "Heard ", g, s.name, now);
    });
  }

  function busy(){ return over || !!list.querySelector(":focus-visible"); }
  function place(s){ return s.row ? s.row.rowIndex : 1e6; }

  function tick(){
    if (!feed || document.hidden || !visible) return;
    var now = Date.now(), changed = false, up = [];
    sats.forEach(function(s){
      var k = O.look(s.orb, SITE, now), was = s.up;
      s.up = !!k && k.el > 0;
      if (s.up){
        s.az = k.az; s.el = k.el; s.range = k.range;
        s.rate = O.rangeRate(s.orb, SITE, now);
        if (!was || now > s.set) s.set = O.sets(s.orb, SITE, now);
        up.push(s);
      } else if (was){
        drop(s);
        if (picked === s.id) picked = 0;
        if (peeked === s.id) peeked = 0;
      }
      if (s.up !== was) changed = true;
    });

    say($("sky-clock"), clockFmt.format(now) + " IST");
    say($("sky-count"), up.length + (up.length === 1 ? " satellite" : " satellites"));
    if (!next || next.at <= now){
      next = null;
      var reach = SEARCH_MIN;
      sats.forEach(function(s){
        if (s.up) return;
        var t = O.nextRise(s.orb, SITE, now, reach);
        if (t){ next = {sat: s, at: t}; reach = (t - now) / MINUTE; }
      });
    }
    say($("sky-next"), next ? next.sat.name : "None in the next " + SEARCH_MIN + " minutes");
    say($("sky-next-t"), next ? "in " + span(next.at - now) : "");

    if (changed || !sorted || (now - sorted >= 15000 && !busy())){
      var still = sorted && busy();
      sorted = now;
      up.sort(function(a, b){ return still ? place(a) - place(b) : b.el - a.el; });
      up.forEach(function(s, i){
        if (!s.row) addRow(s);
        if (rows.children[i] !== s.row) rows.insertBefore(s.row, rows.children[i] || null);
        s.row.hidden = !showAll && i >= LIST_ROWS;
      });
      more.hidden = up.length <= LIST_ROWS;
      say(more, showAll ? "Show the highest " + LIST_ROWS : "Show all " + up.length);
      $("sky-empty").hidden = up.length > 0;
      rows.parentNode.hidden = !up.length;
    }

    var focus = byId(peeked) || byId(picked);
    if (!focus || !focus.up) focus = up.reduce(function(a, b){ return !a || b.el > a.el ? b : a; }, null);
    up.forEach(function(s){
      if (!s.row) return;
      say(s.cTune, tuned(s.sigs[0], s.rate));
      say(s.cEl, Math.round(s.el) + "° " + SHORT[eighth(s.az)]);
      say(s.cSet, span(s.set - now));
      freshen(s.heard, "", s.sigs[0], s.name, now);
      s.row.className = s === focus ? "on" : "";
      s.btn.setAttribute("aria-pressed", picked === s.id);
    });
    paint(up, focus, now);
    detail(focus, now);
    passRows(now);
  }

  function findPasses(){
    var now = Date.now();
    soon = [];
    WATCH.forEach(function(id){
      var s = byId(id);
      if (!s) return;
      O.passes(s.orb, SITE, now - 25 * MINUTE, PASS_HOURS, MINUTE).forEach(function(p){
        if (p.los > now && p.maxEl >= PASS_MIN_EL) soon.push({sat: s, pass: p});
      });
    });
    soon.sort(function(a, b){ return a.pass.aos - b.pass.aos; });
    $("next-passes").hidden = !soon.length;
    passRows(now, true);
  }
  function passRows(now, force){
    var stale = force;
    while (soon.length && soon[0].pass.los <= now){ soon.shift(); stale = true; }
    soon.slice(0, PASS_ROWS).forEach(function(r){
      var live = r.pass.aos <= now;
      if (r.live !== live){ r.live = live; stale = true; }
    });
    if (!stale) return;
    var body = $("passes-rows");
    body.textContent = "";
    soon.slice(0, PASS_ROWS).forEach(function(r){
      var tr = body.appendChild(make("tr", r.live ? "on" : "")), g = r.sat.sigs[0];
      var sat = tr.appendChild(make("td", "sat", r.sat.name));
      sat.appendChild(make("span", "role", (g.hz / 1e6).toFixed(3) + " MHz, " + describe(g)));
      var path = SHORT[eighth(r.pass.azRise)] + " → " + SHORT[eighth(r.pass.azSet)], lasts = span(r.pass.los - r.pass.aos);
      var t = tr.appendChild(make("td", "num", (dayFmt.format(r.pass.aos) + " " + clockFmt.format(r.pass.aos)).toUpperCase()));
      t.appendChild(make("span", "role narrow", path + ", lasts " + lasts));
      if (r.live) t.appendChild(make("span", "role now", "Up now"));
      tr.appendChild(make("td", "el num", Math.round(r.pass.maxEl) + "°"));
      tr.appendChild(make("td", "wide", path));
      tr.appendChild(make("td", "num wide", lasts));
    });
  }

  function credit(){
    var foot = $("passes-foot"), made = feed.made * 1000, age = Date.now() - made;
    foot.textContent = "Positions are worked out in your browser for 30.77°N 76.57°E, and all times are IST. " +
      "Frequencies in the live list already include the Doppler shift at the campus. " +
      (age > 3 * DAY ? "The orbit data is " + Math.round(age / DAY) + " days old, so treat the times as approximate. " : "") +
      "Orbits and signal reports come from ";
    foot.appendChild(link("https://db.satnogs.org/", "SatNOGS DB"));
    foot.appendChild(document.createTextNode(" and "));
    foot.appendChild(link("https://network.satnogs.org/", "SatNOGS Network"));
    foot.appendChild(document.createTextNode(" under "));
    foot.appendChild(link("https://creativecommons.org/licenses/by-sa/4.0/", "CC BY-SA 4.0"));
    foot.appendChild(document.createTextNode(", updated " + dateFmt.format(made) + "."));
  }

  function idle(job){
    if ("requestIdleCallback" in window) requestIdleCallback(job, {timeout: 2000});
    else setTimeout(job, 1);
  }
  function show(d){
    var fresh = unpack(d);
    sats.forEach(drop);
    sats = fresh;
    feed = d;
    next = null;
    sorted = shown = peeked = 0;
    status.hidden = true;
    sky.hidden = false;
    tick();
    credit();
    idle(findPasses);
  }
  function fail(){
    if (feed && usable(feed)){
      credit();
      idle(findPasses);
      return;
    }
    feed = null;
    sky.hidden = $("next-passes").hidden = true;
    $("passes-foot").textContent = "";
    status.hidden = false;
    status.className = "passes-status err";
    status.textContent = "The live sky could not be loaded. Please try again in a few minutes, or look at the ";
    status.appendChild(link("https://network.satnogs.org/", "SatNOGS network"));
    status.appendChild(document.createTextNode("."));
  }

  list.addEventListener("pointerenter", function(e){ over = e.pointerType === "mouse"; });
  list.addEventListener("pointerleave", function(){ over = false; });
  more.addEventListener("click", function(){ showAll = !showAll; sorted = 0; tick(); });
  if ("IntersectionObserver" in window){
    new IntersectionObserver(function(en){
      visible = en[en.length - 1].isIntersecting;
      if (visible) tick();
    }, {rootMargin: "200px"}).observe(section);
  }
  document.addEventListener("visibilitychange", tick);
  if ("ResizeObserver" in window) new ResizeObserver(tick).observe(map);
  else addEventListener("resize", tick);

  var beat = reduce ? 5000 : 1000;
  function run(){
    setTimeout(run, beat - Date.now() % beat);
    tick();
  }
  idle(function(){
    load().then(show).catch(fail);
    setInterval(function(){ load().then(show).catch(fail); }, HOUR);
    run();
  });
})();
