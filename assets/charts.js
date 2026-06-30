/* ──────────────────────────────────────────────────────────────────────────
   EKIS Analytics — DEMO charts
   Hand-rolled SVG charts (no Recharts / no external deps) reproducing the EKIS
   look: composed bar+line (dual axis, optional YoY ghost), donut, multi-line,
   simple bars — all with EKIS-styled hover tooltips and entrance animation.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  var COLORS = ['#E5384F', '#6366F1', '#10B981', '#F59E0B', '#0EA5E9', '#8B5CF6', '#FB923C', '#14B8A6', '#EC4899', '#64748B'];
  var BRAND = '#E5384F', POSITIVE = '#10B981', INK = '#16171D';

  // ── Shared tooltip ────────────────────────────────────────────────────────
  var tipEl = null;
  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'chart-tip'; document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(html, x, y) { var t = tip(); t.innerHTML = html; t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.add('show'); }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function niceMax(max) {
    if (max <= 0) return 1;
    var exp = Math.floor(Math.log10(max)), f = max / Math.pow(10, exp), nf;
    if (f <= 1) nf = 1; else if (f <= 2) nf = 2; else if (f <= 2.5) nf = 2.5; else if (f <= 5) nf = 5; else nf = 10;
    return nf * Math.pow(10, exp);
  }
  function ticks(max, n) {
    var nm = niceMax(max), step = nm / n, out = [];
    for (var i = 0; i <= n; i++) out.push(step * i);
    return { max: nm, vals: out };
  }
  function width(host) { return Math.max(280, Math.round(host.clientWidth || host.getBoundingClientRect().width || 600)); }
  function roundedTop(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return 'M' + x + ',' + (y + h) + ' L' + x + ',' + (y + r) +
      ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      ' L' + (x + w - r) + ',' + y + ' Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) +
      ' L' + (x + w) + ',' + (y + h) + ' Z';
  }
  // Catmull-Rom → cubic bezier smoothing
  function smoothPath(pts) {
    if (pts.length === 0) return '';
    if (pts.length < 3) return 'M' + pts.map(function (p) { return p.x + ',' + p.y; }).join(' L');
    var d = 'M' + pts[0].x + ',' + pts[0].y;
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      var c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += ' C' + c1x + ',' + c1y + ' ' + c2x + ',' + c2y + ' ' + p2.x + ',' + p2.y;
    }
    return d;
  }
  function labelStep(n, plotW) { var maxL = Math.max(2, Math.floor(plotW / 62)); return Math.max(1, Math.ceil(n / maxL)); }

  // ── Composed bar + line (dual axis, optional YoY ghost) ─────────────────────
  function evolution(host, data, opts) {
    opts = opts || {};
    var W = width(host), H = opts.height || 300;
    var mL = 56, mR = 44, mT = 12, mB = 26;
    var pw = W - mL - mR, ph = H - mT - mB;
    var n = data.length || 1;
    var showPrev = !!opts.showPrev;

    var maxBar = 0, maxLine = 0;
    data.forEach(function (d) {
      maxBar = Math.max(maxBar, d.bar || 0, showPrev ? (d.barPrev || 0) : 0);
      maxLine = Math.max(maxLine, d.line || 0, showPrev ? (d.linePrev || 0) : 0);
    });
    var L = ticks(maxBar, 4), R = ticks(maxLine, 4);
    var band = pw / n;
    var fmtBar = opts.formatBar || String, fmtLine = opts.formatLine || String;

    var svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" preserveAspectRatio="none">';
    // grid + left axis labels
    for (var g = 0; g <= 4; g++) {
      var gy = mT + ph - (L.vals[g] / L.max) * ph;
      svg += '<line class="grid-line" x1="' + mL + '" y1="' + gy + '" x2="' + (W - mR) + '" y2="' + gy + '"/>';
      svg += '<text class="axis-text" x="' + (mL - 8) + '" y="' + (gy + 3) + '" text-anchor="end">' + esc(fmtBar(L.vals[g])) + '</text>';
    }
    // right axis labels
    for (var rg = 0; rg <= 4; rg++) {
      var ry = mT + ph - (R.vals[rg] / R.max) * ph;
      svg += '<text class="axis-text" x="' + (W - mR + 8) + '" y="' + (ry + 3) + '" text-anchor="start">' + esc(fmtLine(Math.round(R.vals[rg]))) + '</text>';
    }
    // bars
    var bw = Math.min(34, band * (showPrev ? 0.62 : 0.56));
    data.forEach(function (d, i) {
      var cx = mL + band * i + band / 2;
      var delay = (i / n * 0.25).toFixed(2);
      if (showPrev) {
        var gh = (d.barPrev || 0) / L.max * ph, gx = cx - bw / 2 - bw * 0.52;
        if (gh > 0) svg += '<path d="' + roundedTop(gx, mT + ph - gh, bw * 0.92, gh, 4) + '" fill="rgba(16,17,29,0.12)" style="transform-box:fill-box;transform-origin:bottom;animation:growUp .5s ease ' + delay + 's both"/>';
        var bh = (d.bar || 0) / L.max * ph, bx = cx - bw / 2 + bw * 0.10;
        if (bh > 0) svg += '<path d="' + roundedTop(bx, mT + ph - bh, bw * 0.92, bh, 4) + '" fill="' + BRAND + '" style="transform-box:fill-box;transform-origin:bottom;animation:growUp .5s ease ' + delay + 's both"/>';
      } else {
        var h = (d.bar || 0) / L.max * ph;
        if (h > 0) svg += '<path d="' + roundedTop(cx - bw / 2, mT + ph - h, bw, h, 4) + '" fill="' + BRAND + '" style="transform-box:fill-box;transform-origin:bottom;animation:growUp .5s ease ' + delay + 's both"/>';
      }
    });
    // lines
    function linePts(key) { return data.map(function (d, i) { return { x: mL + band * i + band / 2, y: mT + ph - ((d[key] || 0) / R.max) * ph }; }); }
    if (showPrev) {
      var pp = smoothPath(linePts('linePrev'));
      svg += '<path d="' + pp + '" fill="none" stroke="' + INK + '" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="4 4" />';
    }
    var lp = linePts('line'), lpath = smoothPath(lp);
    svg += '<path d="' + lpath + '" fill="none" stroke="' + POSITIVE + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" pathLength="100" style="stroke-dasharray:100;animation:drawIn .7s ease both" />';
    // x labels
    var step = labelStep(n, pw);
    data.forEach(function (d, i) {
      if (i % step !== 0 && i !== n - 1) return;
      svg += '<text class="axis-text" x="' + (mL + band * i + band / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.label) + '</text>';
    });
    // hover overlay
    svg += '<rect x="' + mL + '" y="' + mT + '" width="' + pw + '" height="' + ph + '" fill="transparent" data-hover="1"/>';
    svg += '<line data-guide="1" x1="0" y1="' + mT + '" x2="0" y2="' + (mT + ph) + '" stroke="rgba(16,17,29,0.12)" style="display:none"/>';
    svg += '</svg>';
    host.innerHTML = svg;

    var svgEl = host.querySelector('svg'), guide = host.querySelector('[data-guide]'), overlay = host.querySelector('[data-hover]');
    overlay.addEventListener('mousemove', function (e) {
      var rect = svgEl.getBoundingClientRect(), sx = (e.clientX - rect.left) * (W / rect.width);
      var i = Math.max(0, Math.min(n - 1, Math.floor((sx - mL) / band)));
      var cx = mL + band * i + band / 2;
      guide.setAttribute('x1', cx); guide.setAttribute('x2', cx); guide.style.display = '';
      var d = data[i];
      var html = '<div class="tt-title">' + esc(d.label) + '</div>';
      html += row(BRAND, opts.barName, fmtBar(d.bar));
      if (showPrev) html += row('rgba(16,17,29,0.45)', opts.barName + ' (last yr)', fmtBar(d.barPrev || 0));
      html += row(POSITIVE, opts.lineName, fmtLine(d.line));
      if (showPrev) html += row(INK, opts.lineName + ' (last yr)', fmtLine(d.linePrev || 0));
      showTip(html, e.clientX, rect.top + mT + 4);
    });
    overlay.addEventListener('mouseleave', function () { hideTip(); guide.style.display = 'none'; });
  }

  function row(color, name, val) {
    return '<div class="tt-row"><span class="tt-dot" style="background:' + color + '"></span><span class="tt-name">' + esc(name) + ':</span> <span class="tt-val">' + esc(val) + '</span></div>';
  }

  // ── Multi-line (e.g. New vs Recurring) ──────────────────────────────────────
  function multiline(host, data, opts) {
    var W = width(host), H = opts.height || 300;
    var mL = 56, mR = 14, mT = 12, mB = 26, pw = W - mL - mR, ph = H - mT - mB, n = data.length || 1;
    var max = 0; data.forEach(function (d) { max = Math.max(max, d.a || 0, d.b || 0); });
    var L = ticks(max, 4), band = pw / n, fmt = opts.format || String;

    var svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" preserveAspectRatio="none">';
    for (var g = 0; g <= 4; g++) {
      var gy = mT + ph - (L.vals[g] / L.max) * ph;
      svg += '<line class="grid-line" x1="' + mL + '" y1="' + gy + '" x2="' + (W - mR) + '" y2="' + gy + '"/>';
      svg += '<text class="axis-text" x="' + (mL - 8) + '" y="' + (gy + 3) + '" text-anchor="end">' + esc(fmt(L.vals[g])) + '</text>';
    }
    function pts(key) { return data.map(function (d, i) { return { x: mL + band * i + band / 2, y: mT + ph - ((d[key] || 0) / L.max) * ph }; }); }
    svg += '<path d="' + smoothPath(pts('b')) + '" fill="none" stroke="' + opts.bColor + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" pathLength="100" style="stroke-dasharray:100;animation:drawIn .7s ease .1s both"/>';
    svg += '<path d="' + smoothPath(pts('a')) + '" fill="none" stroke="' + opts.aColor + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" pathLength="100" style="stroke-dasharray:100;animation:drawIn .7s ease both"/>';
    var step = labelStep(n, pw);
    data.forEach(function (d, i) { if (i % step !== 0 && i !== n - 1) return; svg += '<text class="axis-text" x="' + (mL + band * i + band / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.label) + '</text>'; });
    svg += '<rect x="' + mL + '" y="' + mT + '" width="' + pw + '" height="' + ph + '" fill="transparent" data-hover="1"/>';
    svg += '<line data-guide="1" x1="0" y1="' + mT + '" x2="0" y2="' + (mT + ph) + '" stroke="rgba(16,17,29,0.12)" style="display:none"/>';
    svg += '</svg>';
    host.innerHTML = svg;
    host.insertAdjacentHTML('beforeend',
      '<div class="line-legend"><span><i style="background:' + opts.aColor + '"></i>' + esc(opts.aName) + '</span><span><i style="background:' + opts.bColor + '"></i>' + esc(opts.bName) + '</span></div>');

    var svgEl = host.querySelector('svg'), guide = host.querySelector('[data-guide]'), overlay = host.querySelector('[data-hover]');
    overlay.addEventListener('mousemove', function (e) {
      var rect = svgEl.getBoundingClientRect(), sx = (e.clientX - rect.left) * (W / rect.width);
      var i = Math.max(0, Math.min(n - 1, Math.floor((sx - mL) / band))), cx = mL + band * i + band / 2, d = data[i];
      guide.setAttribute('x1', cx); guide.setAttribute('x2', cx); guide.style.display = '';
      showTip('<div class="tt-title">' + esc(d.label) + '</div>' + row(opts.aColor, opts.aName, fmt(d.a)) + row(opts.bColor, opts.bName, fmt(d.b)), e.clientX, rect.top + mT + 4);
    });
    overlay.addEventListener('mouseleave', function () { hideTip(); guide.style.display = 'none'; });
  }

  // ── Simple bars (single series) ─────────────────────────────────────────────
  function simplebar(host, data, fmt, color) {
    color = color || BRAND;
    var W = width(host), H = 240, mL = 48, mR = 10, mT = 12, mB = 26, pw = W - mL - mR, ph = H - mT - mB, n = data.length || 1;
    var max = 0; data.forEach(function (d) { max = Math.max(max, d.value || 0); });
    var L = ticks(max, 4), band = pw / n, bw = Math.min(36, band * 0.6);
    var svg = '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" preserveAspectRatio="none">';
    for (var g = 0; g <= 4; g++) {
      var gy = mT + ph - (L.vals[g] / L.max) * ph;
      svg += '<line class="grid-line" x1="' + mL + '" y1="' + gy + '" x2="' + (W - mR) + '" y2="' + gy + '"/>';
      svg += '<text class="axis-text" x="' + (mL - 8) + '" y="' + (gy + 3) + '" text-anchor="end">' + esc(fmt(L.vals[g])) + '</text>';
    }
    data.forEach(function (d, i) {
      var h = (d.value || 0) / L.max * ph, x = mL + band * i + band / 2 - bw / 2, delay = (i / n * 0.3).toFixed(2);
      if (h > 0) svg += '<path d="' + roundedTop(x, mT + ph - h, bw, h, 4) + '" fill="' + color + '" style="transform-box:fill-box;transform-origin:bottom;animation:growUp .5s ease ' + delay + 's both"/>';
      svg += '<text class="axis-text" x="' + (mL + band * i + band / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(d.label) + '</text>';
    });
    data.forEach(function (d, i) {
      var x = mL + band * i, cx = mL + band * i + band / 2;
      svg += '<rect x="' + x + '" y="' + mT + '" width="' + band + '" height="' + ph + '" fill="transparent" data-i="' + i + '"/>';
    });
    svg += '</svg>';
    host.innerHTML = svg;
    var svgEl = host.querySelector('svg');
    Array.prototype.forEach.call(host.querySelectorAll('[data-i]'), function (r) {
      r.addEventListener('mousemove', function (e) {
        var d = data[+r.getAttribute('data-i')];
        showTip('<div class="tt-title">' + esc(d.label) + '</div><div class="tt-val">' + esc(fmt(d.value)) + '</div>', e.clientX, e.clientY - 12);
      });
      r.addEventListener('mouseleave', hideTip);
    });
  }

  // ── Donut + legend ──────────────────────────────────────────────────────────
  function polar(cx, cy, r, angle) { var a = (angle - 90) * Math.PI / 180; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; }
  function arc(cx, cy, rO, rI, a0, a1) {
    var o0 = polar(cx, cy, rO, a0), o1 = polar(cx, cy, rO, a1), i1 = polar(cx, cy, rI, a1), i0 = polar(cx, cy, rI, a0);
    var large = (a1 - a0) % 360 > 180 ? 1 : 0;
    return 'M' + o0.x + ',' + o0.y + ' A' + rO + ',' + rO + ' 0 ' + large + ' 1 ' + o1.x + ',' + o1.y +
      ' L' + i1.x + ',' + i1.y + ' A' + rI + ',' + rI + ' 0 ' + large + ' 0 ' + i0.x + ',' + i0.y + ' Z';
  }
  function donut(host, slices, fmt) {
    var top = slices.slice(0, 8);
    var total = top.reduce(function (a, s) { return a + s.amount; }, 0);
    var cx = 90, cy = 120, rO = 78, rI = rO * 0.62, gap = 2;
    var svg = '<svg class="donut-svg" viewBox="0 0 180 240" style="animation:fadeIn .5s ease both">';
    if (total <= 0) {
      svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ((rO + rI) / 2) + '" fill="none" stroke="rgba(16,17,29,0.06)" stroke-width="' + (rO - rI) + '"/>';
    } else {
      var ang = 0;
      top.forEach(function (s, i) {
        var sweep = (s.amount / total) * 360;
        var a0 = ang + gap / 2, a1 = ang + sweep - gap / 2;
        if (a1 > a0) svg += '<path d="' + arc(cx, cy, rO, rI, a0, a1) + '" fill="' + COLORS[i % COLORS.length] + '" data-i="' + i + '" style="cursor:pointer"/>';
        ang += sweep;
      });
    }
    svg += '</svg>';
    var legend = '<ul class="donut-legend">';
    top.forEach(function (s, i) {
      legend += '<li><span class="lg-dot" style="background:' + COLORS[i % COLORS.length] + '"></span>' +
        '<span class="lg-name">' + esc(s.name) + '</span>' +
        '<span class="lg-amt">' + esc(fmt(s.amount)) + '</span>' +
        '<span class="lg-pct">' + s.percentage.toFixed(1) + '%</span></li>';
    });
    legend += '</ul>';
    host.innerHTML = '<div class="donut-wrap">' + svg + legend + '</div>';
    Array.prototype.forEach.call(host.querySelectorAll('[data-i]'), function (p) {
      p.addEventListener('mousemove', function (e) {
        var s = top[+p.getAttribute('data-i')];
        showTip('<div class="tt-title">' + esc(s.name) + '</div><div class="tt-val">' + esc(fmt(s.amount)) + ' · ' + s.percentage.toFixed(1) + '%</div>', e.clientX, e.clientY - 12);
      });
      p.addEventListener('mouseleave', hideTip);
    });
  }

  window.CHARTS = { evolution: evolution, multiline: multiline, simplebar: simplebar, donut: donut, COLORS: COLORS, hideTip: hideTip };
})();
