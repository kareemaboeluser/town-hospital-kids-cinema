/* cinema.js — v1.0.0
   ------------------------------------------------------------------
   A shot list drives the page.

   The list is the one the rhythm checker eats (design-system/rhythm.html):
   per shot a name, from-vh, to-vh, cut type and event density. This file adds
   the choreography inside each shot and plays the whole thing with GSAP 3,
   ScrollTrigger and Lenis.

   Load order (all three before this file):
     <script src=".../gsap.min.js"></script>
     <script src=".../ScrollTrigger.min.js"></script>
     <script src=".../lenis.min.js"></script>
     <script src=".../system/cinema.js"></script>

   Usage:
     var cinema = Cinema.create({
       stage: '#cinema-stage',
       spacer: '#cinema-scroll',
       shots: [ { name:'الافتتاح', from:0, to:100, cut:'none', el:'#s1',
                  init:[{target:'.h', set:{yPercent:110}}],
                  events:[{label:'السطر يصعد', at:0.34, dur:0.22, target:'.h', to:{yPercent:0}}] },
                ... ]
     });

   Markup contract:
     <div id="cinema-scroll">          the spacer; the engine sets its height
       <div id="cinema-stage">          position:sticky; top:0; height:100vh
         <section id="s1">…</section>   one layer per shot, absolutely stacked
       </div>
     </div>

   The engine never hides content for good: with scripting off, with motion
   reduced, or with GSAP missing, create() returns null, no class is added and
   the page stays a plain stack of readable sections. The page's CSS decides
   what the cinematic state looks like, keyed off html.cinema-ok.

   Felt time: one pace for the whole page, 1.4 s per 100vh. Every duration in a
   list can be given as a fraction of its shot (`dur`) or in milliseconds
   (`ms`); both are converted to vh with that pace, so a cut that lasts 600ms
   in the storyboard occupies 42.9vh of scroll here.
   ------------------------------------------------------------------ */
(function (global) {
  'use strict';

  var VERSION = '1.3.0';
  var CUTS = { none: 1, hc: 1, ca: 1, ds: 1, mc: 1 };

  var DEFAULTS = {
    pace: 1.4,            /* seconds per 100vh, the phase-6 factor */
    stage: '#cinema-stage',
    spacer: '#cinema-scroll',
    lenis: { lerp: 0.085, wheelMultiplier: 1, smoothWheel: true },
    dissolveMs: 600,      /* DS default */
    motionCutMs: 200,     /* MC landing settle */
    caTravel: 0.55,       /* CA: how far each side travels, in screens */
    caWindow: 14,         /* CA: the window before the boundary, in vh */
    hcLag: 0.8,           /* vh of overlap so an exact-boundary frame is never empty */
    noneLag: 0.8,
    introDelay: 0.2        /* s before the load-time intro of the first shot */
  };

  /* ---------- helpers ---------- */
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = parseFloat(String(v).replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : null;
  }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var s = arguments[i];
      if (!s) continue;
      for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k];
    }
    return t;
  }

  /* ---------- the list ---------- */
  function normalize(list) {
    if (!Array.isArray(list) || !list.length) throw new Error('cinema: shots must be a non-empty array');
    var cursor = 0;
    return list.map(function (o, i) {
      if (typeof o === 'number') o = { vh: o };
      var from = num(o.from), to = num(o.to), vh = num(o.vh);
      if (from === null) from = cursor;
      if (to === null) to = from + (vh !== null ? vh : 100);
      if (!(to > from)) throw new Error('cinema: shot ' + (i + 1) + ' ends at or before it starts');
      var cut = String(o.cut || 'none').toLowerCase();
      if (!CUTS[cut]) throw new Error('cinema: unknown cut "' + cut + '" on shot ' + (i + 1));
      var s = {
        i: i, n: i + 1,
        name: o.name || ('shot ' + (i + 1)),
        from: from, to: to, cut: cut,
        role: num(o.role),
        el: o.el || ('#shot-' + (i + 1)),
        init: o.init || [],
        intro: o.intro || [],
        events: o.events || [],
        cutOpts: o.cutOpts || {},
        seam: o.seam || null,
        fill: !!o.fill
      };
      var d = num(o.density);
      s.density = d !== null ? d : +(s.events.length / ((to - from) / 100)).toFixed(2);
      cursor = to;
      return s;
    });
  }

  /* ---------- create ---------- */
  function create(cfg) {
    var opt = assign({}, DEFAULTS, cfg || {});
    var shots = normalize(opt.shots);
    var total = shots[shots.length - 1].to;
    var root = document.documentElement;

    var reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !global.gsap || !global.ScrollTrigger || !global.Lenis) return null;

    var stage = q(opt.stage), spacer = q(opt.spacer);
    if (!stage || !spacer) throw new Error('cinema: stage and spacer elements are required');

    var gsap = global.gsap;
    gsap.registerPlugin(global.ScrollTrigger);
    global.ScrollTrigger.config({ ignoreMobileResize: true });

    function vh() { return window.innerHeight / 100; }
    function setVH() { root.style.setProperty('--vh', vh() + 'px'); }
    setVH();
    root.classList.add('cinema-ok');
    root.style.setProperty('--cinema-total', total);
    spacer.style.height = 'calc(var(--vh) * ' + (total + 100) + ')';

    var msToVh = function (ms) { return ms / 1000 / opt.pace * 100; };
    var px = function (screens) { return function () { return screens * window.innerHeight; }; };

    var layers = shots.map(function (s) {
      var el = q(s.el);
      if (!el) throw new Error('cinema: no layer for "' + s.name + '" (' + s.el + ')');
      return el;
    });

    /* ---------- the fill contract ----------
       A shot's frame is exactly one screen, but its content is often shorter
       on a tall phone: the leftover then pools at the bottom as dead space.
       `fill: true` hands the leftover to the shot's first child (the image)
       and keeps the rest at their own height, so the last line closes the
       frame instead of floating above it. Documented in cinema.html. */
    var BASE_ID = 'cinema-base';
    if (!document.getElementById(BASE_ID)) {
      var st = document.createElement('style');
      st.id = BASE_ID;
      /* The fill lands on the shot's single wrapper, not on the shot layer:
         a page lays its content out in a child (.door, .card) and that child
         is the grid, so styling the layer would style nothing.
         align-content is doubled on purpose: a page that sets its own
         align-content on that child (`.cinema-ok .door{align-content:center}`,
         two classes) otherwise outranks the engine and the fill packs the
         rows to the middle instead of distributing them. The row template
         stays at one class so a page can still take over the rows for its
         own breakpoint. */
      st.textContent =
        '[data-cn-box]{display:grid;grid-template-rows:minmax(0,1fr) auto auto}' +
        '[data-cn-box][data-cn-box]{align-content:stretch}' +
        '[data-cn-box]>:first-child{min-block-size:0;overflow:hidden}' +
        '[data-cn-box]>:first-child img{block-size:100%;object-fit:cover}';
      document.head.appendChild(st);
    }
    /* the box that holds the content, found by walking the single-child chain
       down from the layer: a page wraps its shot in .frame > .door and the
       grid is the deepest of those, not the layer itself */
    function contentBox(layer) {
      var el = layer;
      for (var guard = 0; guard < 8; guard++) {
        var kids = Array.prototype.filter.call(el.children, function (c) {
          return c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE';
        });
        if (kids.length !== 1) break;
        var ownText = false;
        for (var n = el.firstChild; n; n = n.nextSibling) {
          if (n.nodeType === 3 && n.textContent.replace(/\s/g, '').length) { ownText = true; break; }
        }
        if (ownText) break;
        el = kids[0];
      }
      return el;
    }
    shots.forEach(function (s, i) {
      if (!s.fill) return;
      layers[i].classList.add('cn-fill');
      layers[i].setAttribute('data-cn-fill', '');
      var box = contentBox(layers[i]);
      box.setAttribute('data-cn-box', '');
    });

    var EVENTS = [], CUTLOG = [], evSeq = 0;

    var tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: spacer,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: syncA11y
      }
    });

    /* ---------- initial states ----------
       If the engine boots after the page has already painted, the visitor has
       seen the opening shot; do not zero it under them. The entrance is an
       enhancement for a fast boot, not a gate on the first paint. */
    var bootLate = !!window.__painted || !!(window.performance && performance.now() > 800);
    layers.forEach(function (el, i) {
      gsap.set(el, { autoAlpha: i === 0 ? 1 : 0 });
    });
    if (!bootLate) shots.forEach(function (s) {
      s.init.forEach(function (st) {
        var targets = qa(st.target, layers[s.i]);
        if (!targets.length) return;
        gsap.set(targets, st.set || {});
      });
    });

    /* ---------- the load-time intro ----------
       A scroll-driven entrance leaves the page blank at 0vh: nothing has been
       scrolled, so nothing has played. The first shot therefore opens in real
       time on load, and the scroll range carries only what comes after it. */
    var introTl = null;
    if (!bootLate) shots.forEach(function (s) {
      if (!s.intro.length) return;
      introTl = introTl || gsap.timeline({ delay: opt.introDelay });
      s.intro.forEach(function (e, j) {
        var targets = qa(e.target, layers[s.i]);
        if (!targets.length) return;
        if (e.from) gsap.set(targets, e.from);
        evSeq++;
        EVENTS.push({
          shot: s.n, seq: evSeq, label: e.label || ('intro ' + (j + 1)),
          at: s.from, dur: 0, atPct: 0, intro: true
        });
        introTl.to(targets, assign({}, e.to || {}, {
          duration: (e.dur !== undefined ? e.dur : 300) / 1000,
          ease: e.ease || 'power2.out'
        }), (e.ms || 0) / 1000);
      });
    });

    /* ---------- the shots ---------- */
    shots.forEach(function (s) {
      var len = s.to - s.from;
      s.events.forEach(function (e, j) {
        var at = s.from + (e.at || 0) * len;
        var dur = e.ms !== undefined ? msToVh(e.ms)
                : e.dur !== undefined ? e.dur * len
                : 0;
        var targets = qa(e.target, layers[s.i]);
        if (!targets.length) return;
        evSeq++;
        EVENTS.push({
          shot: s.n, seq: evSeq, label: e.label || ('event ' + j),
          at: +at.toFixed(2), dur: +dur.toFixed(2),
          atPct: +(((at - s.from) / len) * 100).toFixed(1)
        });
        var vars = assign({}, e.to || {}, { duration: dur });
        if (e.ease) vars.ease = e.ease;
        /* travel: a line that only fades in now comes from a distance and
           settles. Only events that have no movement of their own get it. */
        var t = e.to || {};
        if (t.opacity !== undefined && t.y === undefined && t.yPercent === undefined && t.scale === undefined) {
          var d0 = (e.travel !== undefined ? e.travel : 0.04) * window.innerHeight;
          gsap.set(targets, { y: d0 });
          vars.y = 0;
          EVENTS[EVENTS.length - 1].travel = +d0.toFixed(1);
        }
        tl.to(targets, vars, at);
      });
    });

    /* ---------- inside the shot: depth, camera, travel ----------
       A seam buys the boundary and stops there. What is left is that the shot
       itself is a plate: it arrives and then waits. Three mechanisms, all
       continuous over the shot's own length, none of them adding an event:

         depth   the shot's content is split into layers that move at
                 different rates. The rates are the ladder measured off the
                 reference: 0.02 to 0.69 of the camera's travel, linear, no
                 easing. The fastest layer carries a fixed px budget, so the
                 difference between neighbouring layers stays under half a
                 pixel per frame, which is what reads as depth rather than as
                 banding.
         camera  the whole frame scales across the shot instead of sitting at
                 one size. 3% is enough for the eye to read something breathing,
                 and it is linear so it never stops.
         travel  a line that would otherwise only fade in now comes from a
                 distance and settles.

       None of this changes a shot's length, its event count or its density:
       it rides on the shot's existing span and on the events it already has. */
    var CAMLOG = [];
    var DEPTH_RATES = [0.02, 0.19, 0.36, 0.52, 0.69];

    function motionLayers(box) {
      function kidsOf(el) {
        return Array.prototype.filter.call(el.children, function (c) {
          return c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE';
        });
      }
      var out = kidsOf(box);
      /* A text block is one layer, never several: giving the lines inside one
         block different rates collapses the typography, because the gaps
         between them are smaller than the travel. Only wrappers that carry no
         text of their own are opened, so depth separates a photo from a block
         of type, not a line from the line above it. */
      function hasOwnText(el) { return (el.textContent || '').trim().length > 0; }
      for (var pass = 0; pass < 3 && out.length < 4; pass++) {
        var grown = [];
        out.forEach(function (el) {
          var k = kidsOf(el);
          if (k.length >= 2 && !hasOwnText(el)) grown = grown.concat(k); else grown.push(el);
        });
        if (grown.length === out.length) break;
        out = grown;
      }
      return out;
    }

    function buildCamera(s, layer) {
      var cam = s.camera || {};
      var box = contentBox(layer);
      var len = s.to - s.from;
      if (!box || len <= 0) return;
      var scaleD = cam.scale !== undefined ? cam.scale : 0.03;
      var budget = (cam.depth !== undefined ? cam.depth : 0.14) * window.innerHeight;
      var frames = Math.max(1, Math.round(len * opt.pace / 100 * 60));
      var kids = motionLayers(box);

      /* largest block = furthest = slowest; smallest = nearest = fastest */
      var measured = kids.map(function (el) {
        var r = el.getBoundingClientRect();
        return { el: el, area: Math.max(1, r.width * r.height), h: Math.max(1, r.height) };
      }).sort(function (a, b) { return b.area - a.area; });

      var n = Math.min(measured.length, DEPTH_RATES.length);
      if (n < 2) { CAMLOG.push({ shot: s.n, name: s.name, len: len, frames: frames, layers: n, rates: [], fastestPx: 0, slowestPx: 0, adjacentPxPerFrame: 0, scaleDelta: scaleD, minPxPerFrame: 0 }); return; }
      var fastest = DEPTH_RATES[DEPTH_RATES.length - 1];
      var slowest = DEPTH_RATES[0];
      var dfMax = (fastest - slowest) / (n - 1);
      /* the standard: neighbouring layers differ by under half a pixel a
         frame. That caps the budget a shot can carry. */
      /* the sub-half-pixel rule is about the relationship between
         NEIGHBOURING layers, so it only binds from three layers up. A
         two-plane shot has no neighbour to band against and takes the full
         budget. */
      var cap = 0.5 * frames * fastest / dfMax;
      var T = n >= 3 ? Math.min(budget, cap) : budget;

      var used = [];
      for (var k = 0; k < n; k++) {
        var f = slowest + dfMax * k;
        var halfPx = (f / fastest) * T / 2;
        var m = measured[k];
        var pct = halfPx / m.h * 100;
        /* the layer settles INTO its drawn position as the shot completes,
           rather than drifting past it: a block that starts below and arrives
           can never collide with the fixed banner at the top of the frame,
           and the composition the storyboard drew is exact at the boundary. */
        tl.fromTo(m.el, { yPercent: +pct.toFixed(3) },
          { yPercent: 0, duration: len, ease: 'none' }, s.from);
        used.push({ rate: +f.toFixed(2), px: +(halfPx * 2).toFixed(1) });
      }

      if (scaleD) {
        tl.fromTo(box, { scale: 1 }, { scale: 1 + scaleD, duration: len, ease: 'none' }, s.from);
      }

      var fastestPx = used[used.length - 1].px;
      var slowestPx = used[0].px;
      CAMLOG.push({
        shot: s.n, name: s.name, len: len, frames: frames,
        layers: used.length, rates: used.map(function (u) { return u.rate; }),
        budgetPx: +budget.toFixed(1), fastestPx: fastestPx, slowestPx: slowestPx,
        adjacentPxPerFrame: +(((fastestPx - (used.length > 1 ? used[used.length - 2].px : 0)) / frames)).toFixed(3),
        scaleDelta: scaleD,
        scalePxPerFrame: +((scaleD * 100) / frames).toFixed(3),
        minPxPerFrame: +((slowestPx / frames)).toFixed(3)
      });
    }

    shots.forEach(function (s, i) { buildCamera(s, layers[i]); });

    /* ---------- seams: how a boundary is played ----------
       A cut is an event with no duration: at the boundary one layer is on and
       the next is off, in the same frame. Four mechanisms give the boundary a
       duration, and each is opt-in per shot:

         overlap   both shots are on screen for `ms`, crossfading
         velocity  the outgoing content and the incoming content move at the
                   same speed and direction across the window ('stream'), or
                   both come to rest at the boundary ('soft')
         easing    decelerate out, accelerate in, instead of linear
         carry     one element from the outgoing shot is cloned into the stage
                   and stays visible across the boundary, so the eye has an
                   anchor that never cuts

       None of them changes a shot's length, its event count or its density:
       they live inside the window around the boundary, which the shots
       already share. */
    var SEAMLOG = [];

    function stageRect(el) {
      var r = el.getBoundingClientRect(), s0 = stage.getBoundingClientRect();
      return { top: r.top - s0.top, left: r.left - s0.left, width: r.width, height: r.height };
    }

    function buildSeam(a, b, sm, at) {
      var ms = sm.ms !== undefined ? sm.ms : 360;
      var w = msToVh(ms);
      var half = w / 2;
      /* tail: how much of the window sits AFTER the cut. 0.5 centres it; a
         larger tail keeps the outgoing alive until the incoming shot's own
         first event has landed, so no frame is left with faint type only. */
      var tail = sm.tail !== undefined ? sm.tail : 0.5;
      var winStart = Math.max(a.from + 0.2, at - w * (1 - tail));
      var winEnd = Math.min(b.to - 0.2, at + w * tail);
      w = winEnd - winStart;
      var stream = sm.ease === 'stream';
      var push = sm.mode === 'push';
      var through = sm.mode === 'through' || (!sm.mode && !stream);
      var travel = (sm.travel !== undefined ? sm.travel : (push ? 1.0 : 0.14)) * window.innerHeight;
      var boxA = contentBox(layers[a.i]);
      var boxB = contentBox(layers[b.i]);
      var log = {
        between: a.name + ' → ' + b.name, at: at, type: b.cut,
        ms: Math.round(w * opt.pace / 100 * 1000),
        overlapMs: Math.round(w * opt.pace / 100 * 1000),
        mode: sm.mode || 'dissolve',
        travelPx: Math.round(travel), ease: stream ? 'stream' : 'soft',
        carried: 0, mechanisms: []
      };

      /* overlap: both layers on screen for the window.
         push    the outgoing content slides out and the incoming slides in
                 from the far side, so the two never sit on top of each other:
                 one continuous movement through the boundary.
         dissolve both stay where they are and crossfade, which reads softer
                 on image-to-image seams and muddier on text-to-text ones. */
      if (push) {
        tl.set(layers[b.i], { autoAlpha: 1 }, winStart);
        tl.set(layers[a.i], { autoAlpha: 0 }, winEnd + 0.01);
        log.mode = 'push';

      } else if (through) {
        /* through: the outgoing fades out over the first half and the
           incoming fades in over the second, with a short stretch where both
           sit at low opacity. They overlap, but neither is ever opaque at the
           same time as the other, so two lines of type never fight. */
        gsap.set(layers[b.i], { opacity: 0 });
        tl.set(layers[b.i], { visibility: 'visible' }, winStart);
        tl.to(layers[a.i], { opacity: 0, duration: w * 0.85, ease: 'power2.in' }, winStart);
        tl.to(layers[b.i], { opacity: 1, duration: w * 0.85, ease: 'power2.out' }, winStart + w * 0.15);
        tl.set(layers[a.i], { autoAlpha: 0 }, winEnd + 0.01);
        log.mode = 'through';

      } else {
        gsap.set(layers[b.i], { opacity: 0 });
        tl.set(layers[b.i], { visibility: 'visible' }, winStart);
        tl.to(layers[b.i], { opacity: 1, duration: w * 0.62, ease: 'power2.inOut' }, winStart);
        tl.to(layers[a.i], { opacity: 0, duration: w * 0.62, ease: 'power2.inOut' }, winStart + w * 0.38);
        tl.set(layers[a.i], { autoAlpha: 0 }, winEnd + 0.01);
        log.mode = 'dissolve';
      }
      log.mechanisms.push('overlap');

      /* velocity: the same motion on both sides of the boundary */
      /* the travel is centred on the CUT, not on the fade window, so the two
         sides move at one speed where they actually meet. An off-centre
         window (tail) would otherwise put the fast half of the outgoing's
         ease against the slow half of the incoming's. */
      var ts = Math.max(a.from + 0.2, at - w * 0.5);
      var te = Math.min(b.to - 0.2, at + w * 0.5);
      var tw = te - ts;
      gsap.set(boxB, { y: travel });
      tl.to(boxA, { y: -travel, duration: tw, ease: stream ? 'none' : 'power2.out' }, ts);
      tl.to(boxB, { y: 0, duration: tw, ease: stream ? 'none' : 'power2.in' }, ts);
      log.mechanisms.push('velocity');

      /* easing at the seam */
      if (!stream) log.mechanisms.push('easing');

      /* carry: one element survives the boundary */
      var sel = sm.carry && (typeof sm.carry === 'string' ? sm.carry : sm.carry.from);
      var destSel = sm.carry && typeof sm.carry === 'object' ? sm.carry.to : null;
      var src = sel ? q(sel, layers[a.i]) : null;
      if (src) {
        var clone = src.cloneNode(true);
        clone.removeAttribute('id');
        Array.prototype.forEach.call(clone.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
        var r0 = stageRect(src);
        clone.style.cssText += ';position:absolute;margin:0;inset:auto;z-index:40;pointer-events:none;' +
          'top:' + r0.top + 'px;left:' + r0.left + 'px;width:' + r0.width + 'px;height:' + r0.height + 'px;';
        stage.appendChild(clone);
        gsap.set(clone, { autoAlpha: 0 });
        var cfade = sm.carryFade !== undefined ? sm.carryFade : 0.4;
        /* the clone is placed from the source's LIVE rect at the moment the
           window opens, not at build time: the source is usually mid-tween */
        tl.call(function () {
          var r = stageRect(src);
          gsap.set(clone, { top: r.top, left: r.left, width: r.width, height: r.height, autoAlpha: 1 });
          gsap.set(src, { autoAlpha: 0 });   /* one copy on screen, never two */
        }, null, winStart);
        tl.to(clone, { autoAlpha: 0, duration: w * cfade, ease: 'power1.in' }, winEnd - w * cfade);
        var dst = destSel ? q(destSel, layers[b.i]) : null;
        if (dst) {
          var r1 = stageRect(dst);
          tl.to(clone, {
            top: r1.top, left: r1.left, width: r1.width, height: r1.height,
            duration: w, ease: 'none'
          }, winStart);
          gsap.set(dst, { autoAlpha: 0 });
          tl.set(dst, { autoAlpha: 1 }, winEnd + 0.01);
        } else {
          tl.to(clone, { y: -travel * 0.5, duration: w, ease: stream ? 'none' : 'power2.out' }, winStart);
        }
        log.carried = 1;
        log.carrySel = sel + (destSel ? ' → ' + destSel : ' (stays)');
        log.mechanisms.push('carry');
      }

      log.winStart = +winStart.toFixed(2);
      log.winEnd = +winEnd.toFixed(2);
      log.ai = a.i; log.bi = b.i;
      SEAMLOG.push(log);
      return log;
    }

    /* ---------- the cuts ---------- */
    try {
    shots.forEach(function (a, i) {
      var b = shots[i + 1];
      if (!b) return;
      var at = a.to;
      var o = b.cutOpts || {};
      var log = { between: a.name + ' → ' + b.name, at: at, type: b.cut };

      if ((b.cut === 'hc' || b.cut === 'none') && b.seam) {
        buildSeam(a, b, b.seam, at);
        return;

      } else if (b.cut === 'hc' || b.cut === 'none') {
        var lag = o.lag !== undefined ? o.lag : (b.cut === 'hc' ? opt.hcLag : opt.noneLag);
        tl.set(layers[b.i], { autoAlpha: 1 }, at);
        tl.set(layers[a.i], { autoAlpha: 0 }, at + lag);
        log.note = 'instant swap' + (lag ? ' with ' + lag + 'vh overlap' : '');

      } else if (b.cut === 'ca') {
        var win = o.window !== undefined ? o.window : opt.caWindow;
        var travel = o.travel !== undefined ? o.travel : opt.caTravel;
        var outs = qa(o.out || '[data-ca-out]', layers[a.i]);
        var ins = qa(o.in || '[data-ca-in]', layers[b.i]);
        if (!outs.length || !ins.length) {
          throw new Error('cinema: CA between "' + a.name + '" and "' + b.name +
            '" needs out/in elements (cutOpts.out, cutOpts.in)');
        }
        gsap.set(ins, { y: px(travel) });
        tl.set(layers[b.i], { autoAlpha: 1 }, at - win);
        tl.to(outs, { y: px(-travel), duration: win }, at - win);
        tl.to(ins, { y: 0, duration: win }, at - win);
        tl.set(layers[a.i], { autoAlpha: 0 }, at + opt.hcLag);
        log.note = travel + ' screens of travel over ' + win + 'vh, same speed both sides';

      } else if (b.cut === 'ds') {
        var d = msToVh(o.ms !== undefined ? o.ms : opt.dissolveMs);
        gsap.set(layers[b.i], { opacity: 0 });
        tl.set(layers[b.i], { autoAlpha: 1 }, at);
        tl.to(layers[b.i], { opacity: 1, duration: d }, at);
        tl.to(layers[a.i], { opacity: 0, duration: d }, at);
        tl.set(layers[a.i], { autoAlpha: 0 }, at + d + 0.01);
        log.note = (o.ms !== undefined ? o.ms : opt.dissolveMs) + 'ms = ' + +d.toFixed(1) + 'vh';
        log.duration = +d.toFixed(2);

      } else if (b.cut === 'mc') {
        var settle = msToVh(o.settleMs !== undefined ? o.settleMs : opt.motionCutMs);
        tl.set(layers[a.i], { autoAlpha: 0 }, at);
        tl.set(layers[b.i], { autoAlpha: 1 }, at);
        var anchorIn = o.anchorIn ? q(o.anchorIn, layers[b.i]) : null;
        if (anchorIn) {
          gsap.set(anchorIn, { y: 12, autoAlpha: 0 });
          tl.to(anchorIn, { y: 0, autoAlpha: 1, duration: settle }, at);
        }
        log.note = 'number lands in the same frame' + (anchorIn ? ', ' + settle.toFixed(1) + 'vh settle' : '');
        log.anchor = { out: o.anchorOut || null, in: o.anchorIn || null };

      }
      CUTLOG.push(log);
    });
    } catch (err) {
      /* a mis-declared cut must not leave the page in the cinematic state */
      root.classList.remove('cinema-ok');
      throw err;
    }

    /* pin the timeline to the full length so 1 unit is exactly 1vh */
    if (tl.duration() < total) tl.to({}, { duration: 0.001 }, total);

    /* ---------- Lenis ---------- */
    var lenis = new global.Lenis(assign({}, opt.lenis));
    lenis.on('scroll', global.ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);

    /* ---------- accessibility: only the live shot is reachable ---------- */
    function activeIndex() {
      var y = window.scrollY - spacer.offsetTop;
      var v = y / window.innerHeight * 100;
      for (var i = shots.length - 1; i >= 0; i--) if (v >= shots[i].from) return i;
      return 0;
    }
    function syncA11y() {
      var a = activeIndex();
      layers.forEach(function (el, i) {
        var on = i === a;
        if (el.getAttribute('aria-hidden') === (on ? 'false' : 'true')) return;
        el.setAttribute('aria-hidden', on ? 'false' : 'true');
        if ('inert' in el) el.inert = !on;
      });
    }
    syncA11y();

    /* ---------- measurement ---------- */
    /* the visible text and media blocks inside a shot, merged and ordered,
       with their offsets from the frame's top edge */
    function blocksOf(layer) {
      var fr = layer.getBoundingClientRect(), vis = [];
      Array.prototype.forEach.call(layer.querySelectorAll('*'), function (el) {
        var cs = global.getComputedStyle(el);
        if (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.06) return;
        var hasText = false;
        for (var n = el.firstChild; n; n = n.nextSibling) {
          if (n.nodeType === 3 && n.textContent.replace(/\s/g, '').length > 1) { hasText = true; break; }
        }
        var isMedia = el.tagName === 'IMG' || el.tagName === 'FIGURE' || el.tagName === 'PICTURE';
        if (!hasText && !isMedia) return;
        var b = el.getBoundingClientRect();
        if (b.height < 4 || b.width < 4) return;
        vis.push({ top: Math.round(b.top - fr.top), bot: Math.round(b.bottom - fr.top) });
      });
      vis.sort(function (a, b) { return a.top - b.top; });
      var out = [];
      vis.forEach(function (v) {
        var last = out[out.length - 1];
        if (last && v.top <= last.bot + 2) last.bot = Math.max(last.bot, v.bot);
        else out.push({ top: v.top, bot: v.bot });
      });
      return out;
    }

    /* one frame of scrub, in vh: at 1.4s per 100vh a 60Hz frame is 1.19vh */
    function frameVh() { return 100 / opt.pace / 60; }

    /* the speed of the outgoing content just before the boundary and of the
       incoming content just after it, in px per frame. Continuous means the
       two numbers are close in size and the same in sign. */
    function seamSpeeds(sm) {
      var f = frameVh(), saveY = window.scrollY;
      var A = layers[sm.ai], B = layers[sm.bi];
      var boxA = contentBox(A), boxB = contentBox(B);
      function topOf(el, v) {
        jump(v); global.ScrollTrigger.update();
        return el.getBoundingClientRect().top;
      }
      var a1 = topOf(boxA, sm.at - f), a2 = topOf(boxA, sm.at);
      var b1 = topOf(boxB, sm.at), b2 = topOf(boxB, sm.at + f);
      window.scrollTo(0, saveY); global.ScrollTrigger.update();
      return { vOut: +((a2 - a1) / 1).toFixed(1), vIn: +((b2 - b1) / 1).toFixed(1) };
    }

    function measure(withSeams) {
      var h = window.innerHeight;
      var spacerVh = spacer.offsetHeight / h * 100;
      var scrubVh = spacerVh - 100;
      var dur = tl.duration();
      var k = scrubVh / dur;
      var shotsOut = shots.map(function (s) {
        var from = s.from * k, to = s.to * k, len = to - from;
        var evs = EVENTS.filter(function (e) { return e.shot === s.n; });
        /* how much of the frame the content leaves empty: read from the
           visible blocks themselves, not the shot's direct children, because
           a shot usually wraps its content in one element that fills the frame
           and would always report zero */
        var el = layers[s.i], slackPx = null, overflowPx = 0, gapPx = 0;
        if (el) {
          var blocks = blocksOf(el);
          if (blocks.length) {
            var er = el.getBoundingClientRect();
            var lastB = blocks[blocks.length - 1].bot;
            slackPx = Math.round(er.height - lastB);
            overflowPx = slackPx < 0 ? -slackPx : 0;
            if (slackPx < 0) slackPx = 0;
            for (var bi = 1; bi < blocks.length; bi++) {
              gapPx = Math.max(gapPx, blocks[bi].top - blocks[bi - 1].bot);
            }
            gapPx = Math.round(gapPx);
          }
        }
        return {
          n: s.n, name: s.name, cut: s.cut, fill: s.fill,
          slackPx: slackPx, overflowPx: overflowPx, gapPx: gapPx,
          from: +from.toFixed(2), to: +to.toFixed(2), len: +len.toFixed(2),
          felt: +(len * opt.pace / 100).toFixed(2),
          events: evs.length,
          density: +(evs.length / (len / 100)).toFixed(2),
          eventPositions: evs.map(function (e) { return { label: e.label, at: e.at, pct: e.atPct }; })
        };
      });
      var cuts = CUTLOG.map(function (c) {
        var out = { between: c.between, at: +(c.at * k).toFixed(2), type: c.type, note: c.note };
        if (c.anchor && c.anchor.out && c.anchor.in) {
          var A = q(c.anchor.out), B = q(c.anchor.in);
          if (A && B) {
            var ra = A.getBoundingClientRect(), rb = B.getBoundingClientRect();
            out.anchorDelta = {
              dx: +(rb.left - ra.left).toFixed(1),
              dy: +(rb.top - ra.top).toFixed(1),
              dw: +(rb.width - ra.width).toFixed(1),
              dh: +(rb.height - ra.height).toFixed(1)
            };
          }
        }
        return out;
      });
      return {
        version: VERSION,
        viewport: { w: window.innerWidth, h: h },
        pace: opt.pace,
        totalVh: total,
        spacerVh: +spacerVh.toFixed(2),
        scrubVh: +scrubVh.toFixed(2),
        timelineDuration: +dur.toFixed(2),
        mapK: +k.toFixed(4),
        totalEvents: EVENTS.length,
        camera: CAMLOG,
        shots: shotsOut,
        cuts: cuts,
        seams: SEAMLOG.map(function (sm) {
          var o = {
            between: sm.between, at: sm.at, type: sm.type, mode: sm.mode,
            ms: sm.ms, travelPx: sm.travelPx, ease: sm.ease,
            carried: sm.carried, carrySel: sm.carrySel || null,
            mechanisms: sm.mechanisms
          };
          if (withSeams) {
            var sp = seamSpeeds(sm);
            o.vOut = sp.vOut; o.vIn = sp.vIn;
            o.delta = +(Math.abs(sp.vIn - sp.vOut)).toFixed(1);
            o.continuous = o.delta <= Math.max(2, Math.abs(sp.vOut) * 0.25);
          }
          return o;
        })
      };
    }

    /* the exact list the rhythm checker eats */
    function checkerList() {
      var h = window.innerHeight;
      var last = measure().shots;
      return shots.map(function (s, i) {
        var o = { name: s.name, from: s.from, to: s.to, cut: s.cut, density: s.density };
        if (s.role) o.role = s.role;
        var m = last[i];
        if (m && m.slackPx !== null && m.slackPx !== undefined) o.slack = +(m.slackPx / h * 100).toFixed(1);
        if (m && m.gapPx !== undefined) o.gap = +(m.gapPx / h * 100).toFixed(1);
        return o;
      });
    }

    function currentVh() { return (window.scrollY - spacer.offsetTop) / window.innerHeight * 100; }
    function jump(v) {
      var y = spacer.offsetTop + v / 100 * window.innerHeight;
      if (lenis && lenis.scrollTo) lenis.scrollTo(y, { immediate: true });
      else window.scrollTo(0, y);
      global.ScrollTrigger.update();
    }

    var rz;
    window.addEventListener('resize', function () {
      setVH();
      clearTimeout(rz);
      rz = setTimeout(function () { global.ScrollTrigger.refresh(); }, 150);
    });

    var api = {
      version: VERSION,
      shots: shots,
      events: EVENTS,
      cuts: CUTLOG,
      timeline: tl,
      lenis: lenis,
      measure: measure,
      checkerList: checkerList,
      jump: jump,
      currentVh: currentVh,
      syncA11y: syncA11y
    };
    if (typeof opt.onReady === 'function') opt.onReady(api);
    return api;
  }

  global.Cinema = { version: VERSION, create: create, normalize: normalize, cuts: Object.keys(CUTS) };
})(window);
