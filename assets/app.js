/* ──────────────────────────────────────────────────────────────────────────
   EKIS Analytics — DEMO app  (prospect: "Acura Clinics")
   Reproduces the EKIS SPA: top bar, global filters (cross-filtered), tabs,
   Revenue & Appointments views. Pure vanilla JS over the synthetic dataset.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var data = window.EKIS_DEMO;
  var EK = window.EK;
  var C = window.CHARTS;

  var state = {
    preset: '365', customStart: '', customEnd: '', compareYoY: false,
    clinic: 'all', practitioners: [], categories: [], payments: []
  };
  var tab = 'revenue';
  var openMS = null;

  var PERIODS = [['30', '30d'], ['60', '60d'], ['90', '90d'], ['365', '1Y'], ['ytd', 'YTD'], ['custom', 'Custom']];

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function el(id) { return document.getElementById(id); }

  // ── Shell ─────────────────────────────────────────────────────────────────
  function renderShell() {
    var stale = EK.hoursSince(data.lastUpdated) > 7;
    el('app').innerHTML =
      '<header class="topbar">' +
        '<div class="topbar-left">' +
          '<div class="brandmark">E</div>' +
          '<div><h1>' + esc(data.displayName) + '</h1><div class="sub">EKIS Analytics</div></div>' +
        '</div>' +
        '<div class="topbar-right">' +
          '<span class="pill ' + (stale ? 'pill-warn' : 'pill-muted') + '" title="' + esc(data.lastUpdated || '') + '">' +
            '<span class="dot" style="background:' + (stale ? '#F59E0B' : '#10B981') + '"></span>' +
            'Updated ' + esc(EK.relativeFromNow(data.lastUpdated)) +
          '</span>' +
          '<button class="pill pill-muted" id="btn-refresh">Refresh</button>' +
        '</div>' +
      '</header>' +
      '<div class="card p3 mb5"><div class="filterbar" id="filterbar"></div></div>' +
      '<div class="tabs" id="tabs">' +
        '<button class="pill pill-muted" data-tab="revenue">Revenue</button>' +
        '<button class="pill pill-muted" data-tab="appointments">Appointments</button>' +
      '</div>' +
      '<div id="view"></div>';

    buildFilterBar();
    el('btn-refresh').addEventListener('click', function () { applyState(); });
    el('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (!b) return;
      var t = b.getAttribute('data-tab');
      if (t === tab) return;
      tab = t; state.categories = []; closeMS(); applyState();
    });
    applyState();
  }

  // ── Filter bar ──────────────────────────────────────────────────────────────
  function buildFilterBar() {
    var seg = '<div class="seg" id="seg-period">' + PERIODS.map(function (p) {
      return '<button data-period="' + p[0] + '">' + p[1] + '</button>';
    }).join('') + '</div>';
    var dates = '<div class="date-inputs" id="custom-dates" style="display:none">' +
      '<input type="date" id="cstart"><span class="arr">→</span><input type="date" id="cend"></div>';
    var yoy = '<label class="checkbox-pill"><input type="checkbox" id="yoy"> Compare to last year</label>';
    var clinic = '<span class="selpill" id="clinic-pill"><span class="lbl">Clinic</span><select id="clinic-sel"></select></span>';
    var fb = el('filterbar');
    fb.innerHTML = seg + dates + yoy + '<span class="divider"></span>' + clinic +
      ms('practitioner', 'Practitioner') + ms('category', 'Category') + ms('payment', 'Payment') +
      '<button class="pill pill-ghost clear-btn" id="clear">Clear filters</button>';

    // period
    fb.querySelector('#seg-period').addEventListener('click', function (e) {
      var b = e.target.closest('[data-period]'); if (!b) return;
      state.preset = b.getAttribute('data-period'); closeMS(); applyState();
    });
    // custom dates
    el('cstart').addEventListener('change', function (e) { state.customStart = e.target.value; applyState(); });
    el('cend').addEventListener('change', function (e) { state.customEnd = e.target.value; applyState(); });
    // yoy
    el('yoy').addEventListener('change', function (e) { state.compareYoY = e.target.checked; applyState(); });
    // clinic
    el('clinic-sel').addEventListener('change', function (e) { state.clinic = e.target.value; closeMS(); applyState(); });
    // clear
    el('clear').addEventListener('click', function () {
      state.preset = '365'; state.customStart = ''; state.customEnd = ''; state.compareYoY = false;
      state.clinic = 'all'; state.practitioners = []; state.categories = []; state.payments = [];
      closeMS(); applyState();
    });
    // multiselects
    wireMS('practitioner'); wireMS('category'); wireMS('payment');
    document.addEventListener('mousedown', function (e) {
      if (openMS && !e.target.closest('#ms-' + openMS)) closeMS();
    });
  }

  function ms(key, label) {
    return '<div class="ms" id="ms-' + key + '">' +
      '<button class="ms-btn" data-ms="' + key + '"><span class="lbl">' + label + '</span>' +
      '<span class="summary">All</span><span class="caret">▾</span></button>' +
      '<div class="ms-panel"><div class="ms-body"></div></div></div>';
  }

  function msConfig(key) {
    if (key === 'payment') {
      return {
        options: function () { return EK.PAYMENT_FIELDS.slice(); },
        selected: function () { return state.payments; },
        set: function (a) { state.payments = a; },
        labelOf: function (v) { return EK.PAYMENT_LABELS[v] || v; },
        searchable: false
      };
    }
    return {
      options: function () {
        var opts = EK.availableOptions(data, state, tab);
        var list = key === 'practitioner' ? opts.practitioners : opts.categories;
        // keep already-selected values visible even if narrowed out
        var sel = key === 'practitioner' ? state.practitioners : state.categories;
        sel.forEach(function (s) { if (list.indexOf(s) === -1) list.push(s); });
        return list.sort(function (a, b) { return a.localeCompare(b, 'en'); });
      },
      selected: function () { return key === 'practitioner' ? state.practitioners : state.categories; },
      set: function (a) { if (key === 'practitioner') state.practitioners = a; else state.categories = a; },
      labelOf: function (v) { return v; },
      searchable: true
    };
  }

  function wireMS(key) {
    var root = el('ms-' + key);
    root.querySelector('[data-ms]').addEventListener('click', function () {
      if (openMS === key) { closeMS(); return; }
      openMS = key; renderMSPanel(key);
      root.querySelector('.ms-panel').classList.add('open');
    });
  }

  function closeMS() {
    if (!openMS) return;
    var root = el('ms-' + openMS); if (root) root.querySelector('.ms-panel').classList.remove('open');
    openMS = null;
  }

  function renderMSPanel(key, query) {
    var cfg = msConfig(key), opts = cfg.options(), sel = cfg.selected();
    var body = el('ms-' + key).querySelector('.ms-body');
    var filtered = query ? opts.filter(function (o) { return cfg.labelOf(o).toLowerCase().indexOf(query.toLowerCase()) !== -1; }) : opts;
    var html = '';
    if (cfg.searchable) html += '<input class="ms-search" placeholder="Search ' + key + '…" value="' + esc(query || '') + '">';
    html += '<div class="ms-head"><span>' + sel.length + ' of ' + opts.length + '</span>' +
      (sel.length > 0 ? '<button data-clear>Clear</button>' : '') + '</div><div class="ms-list">';
    if (filtered.length === 0) html += '<div class="ms-empty">Nothing found</div>';
    filtered.forEach(function (o) {
      var on = sel.indexOf(o) !== -1;
      html += '<button class="ms-opt' + (on ? ' sel' : '') + '" data-val="' + esc(o) + '">' +
        '<span class="ms-check">' + (on ? '✓' : '') + '</span><span class="txt">' + esc(cfg.labelOf(o)) + '</span></button>';
    });
    html += '</div>';
    body.innerHTML = html;

    if (cfg.searchable) {
      var search = body.querySelector('.ms-search');
      search.addEventListener('input', function (e) { renderMSPanel(key, e.target.value); });
      search.focus();
    }
    var clr = body.querySelector('[data-clear]');
    if (clr) clr.addEventListener('click', function () { cfg.set([]); refreshFilterVisuals(); renderMSPanel(key, query); renderView(); });
    Array.prototype.forEach.call(body.querySelectorAll('[data-val]'), function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-val'); var cur = cfg.selected().slice();
        var i = cur.indexOf(v); if (i === -1) cur.push(v); else cur.splice(i, 1);
        cfg.set(cur); refreshFilterVisuals(); renderMSPanel(key, query); renderView();
      });
    });
  }

  // ── Apply state → update filter visuals + render view ─────────────────────
  function applyState() { refreshTabs(); refreshFilterVisuals(); renderView(); }

  function refreshTabs() {
    Array.prototype.forEach.call(el('tabs').children, function (b) {
      var active = b.getAttribute('data-tab') === tab;
      b.classList.toggle('pill-active', active);
      b.classList.toggle('pill-muted', !active);
    });
  }

  function refreshFilterVisuals() {
    // period
    Array.prototype.forEach.call(el('seg-period').children, function (b) {
      b.classList.toggle('active', b.getAttribute('data-period') === state.preset);
    });
    el('custom-dates').style.display = state.preset === 'custom' ? '' : 'none';
    if (state.customStart) el('cstart').value = state.customStart;
    if (state.customEnd) el('cend').value = state.customEnd;
    el('yoy').checked = state.compareYoY;

    // clinic options (cross-filtered)
    var opts = EK.availableOptions(data, state, tab);
    var clinics = opts.clinics.slice();
    if (state.clinic !== 'all' && clinics.indexOf(state.clinic) === -1) clinics.push(state.clinic);
    var sel = el('clinic-sel');
    sel.innerHTML = '<option value="all">All</option>' + clinics.map(function (c) {
      return '<option value="' + esc(c) + '"' + (c === state.clinic ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    sel.value = state.clinic;
    el('clinic-pill').classList.toggle('on', state.clinic !== 'all');

    // multiselect summaries
    setMSSummary('practitioner', state.practitioners, function (v) { return v; });
    setMSSummary('category', state.categories, function (v) { return v; });
    setMSSummary('payment', state.payments, function (v) { return EK.PAYMENT_LABELS[v] || v; });
    el('ms-payment').style.display = tab === 'revenue' ? '' : 'none';

    // clear button visibility
    var dirty = state.preset !== '365' || state.compareYoY || state.clinic !== 'all' ||
      state.practitioners.length > 0 || state.categories.length > 0 || state.payments.length > 0;
    el('clear').classList.toggle('invisible', !dirty);
  }

  function setMSSummary(key, sel, labelOf) {
    var root = el('ms-' + key), btn = root.querySelector('.ms-btn');
    var summary = sel.length === 0 ? 'All' : sel.length === 1 ? labelOf(sel[0]) : sel.length + ' selected';
    btn.querySelector('.summary').textContent = summary;
    btn.classList.toggle('on', sel.length > 0);
  }

  // ── HTML builders ───────────────────────────────────────────────────────────
  function statCard(o) {
    var delta = '';
    if (o.delta) {
      var up = o.delta.value >= 0;
      delta = '<span class="delta-pill ' + (up ? 'delta-up' : 'delta-down') + '" title="' + esc(o.delta.label || '') + '">' +
        (up ? '▲' : '▼') + ' ' + Math.abs(o.delta.value).toFixed(1) + '%</span>';
    }
    return '<div class="statcard"><div class="sc-label"><span class="dot" style="background:' + o.accent + '"></span>' +
      '<span class="txt">' + esc(o.label) + '</span></div>' +
      '<div class="sc-value-row"><span class="sc-value">' + esc(o.value) + '</span>' + delta + '</div>' +
      (o.sublabel ? '<div class="sc-sub">' + esc(o.sublabel) + '</div>' : '') + '</div>';
  }
  function chartCard(title, subtitle, cls, inner) {
    return '<div class="card p5 ' + (cls || '') + '"><div class="chart-head"><div><h3>' + esc(title) + '</h3>' +
      (subtitle ? '<div class="csub">' + esc(subtitle) + '</div>' : '') + '</div></div>' + inner + '</div>';
  }
  function host(id, minH) { return '<div class="chart-host" id="' + id + '"' + (minH ? ' style="min-height:' + minH + 'px"' : '') + '></div>'; }
  function emptyChart(msg) { return '<div class="empty-chart">' + esc(msg || 'No data for the current filters') + '</div>'; }
  function miniBar(pct, color) {
    return '<div class="minibar"><div class="track"><div class="fill" style="width:' + Math.min(100, pct) + '%;background:' + (color || '#E5384F') + '"></div></div>' +
      '<span class="pct">' + pct.toFixed(1) + '%</span></div>';
  }
  function dataTable(rows, columns, opts) {
    opts = opts || {}; var maxRows = opts.maxRows || 8, rank = opts.rank !== false;
    var shown = rows.slice(0, maxRows);
    if (shown.length === 0) return '<div style="padding:32px 0;text-align:center;font-size:14px;color:var(--ink-35)">' + esc(opts.empty || 'No data') + '</div>';
    var thead = '<tr>' + (rank ? '<th>#</th>' : '') + columns.map(function (c) {
      return '<th class="' + (c.align === 'right' ? 'r' : '') + '"' + (c.width ? ' style="width:' + c.width + '"' : '') + '>' + esc(c.header) + '</th>';
    }).join('') + '</tr>';
    var body = shown.map(function (row, ri) {
      return '<tr>' + (rank ? '<td class="rank">' + (ri + 1) + '</td>' : '') + columns.map(function (c) {
        return '<td class="' + (c.align === 'right' ? 'r' : '') + '">' + c.render(row, ri) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<table class="dt"><thead>' + thead + '</thead><tbody>' + body + '</tbody></table>';
  }
  function funnelHTML(stages, fmt) {
    var max = stages[0] ? stages[0].value : 1;
    return '<div class="funnel">' + stages.map(function (s, i) {
      var pct = max > 0 ? (s.value / max) * 100 : 0;
      var stepPct = i > 0 && stages[i - 1].value > 0 ? (s.value / stages[i - 1].value) * 100 : null;
      var color = C.COLORS[i % C.COLORS.length];
      return '<div><div class="fn-top"><span class="fn-label">' + esc(s.label) + '</span>' +
        '<span class="fn-val">' + esc(fmt(s.value)) + (stepPct != null ? '<span class="fn-step">' + stepPct.toFixed(1) + '%</span>' : '') + '</span></div>' +
        '<div class="fn-track"><div class="fn-fill" style="width:' + Math.max(2, pct) + '%;background:' + color + '"></div></div></div>';
    }).join('') + '</div>';
  }

  // ── Views ─────────────────────────────────────────────────────────────────
  var drawQueue = [];
  function renderView() {
    C.hideTip(); drawQueue = [];
    if (tab === 'revenue') renderRevenue(); else renderAppointments();
    // draw charts after layout
    drawQueue.forEach(function (fn) { fn(); });
  }

  function renderRevenue() {
    var range = EK.resolveRange(state);
    var rows = EK.filterRows(data.revenue, state, { range: range, useCategory: true });
    var rowsAll = EK.filterRows(data.revenue, state, { useCategory: true });
    var cust = EK.scopeCustomers(data.customers, state.clinic);
    var unit = EK.pickUnit(range.start, range.end);

    var kpis = EK.revenueKPIs(rows, rowsAll, state.payments, range);
    var ck = EK.customerKPIs(cust, range);
    var tl = EK.revenueTimeline(rows, unit, state.payments, range);
    var evo = tl.map(function (p) { return { label: p.label, bar: p.revenue, line: p.invoiceCount }; });
    var nvr = tl.map(function (p) { return { label: p.label, a: p.newRevenue, b: p.recurringRevenue }; });

    var revenueDelta = null;
    if (state.compareYoY) {
      var prev = EK.prevYearRange(range);
      var rowsPrev = EK.filterRows(data.revenue, state, { range: prev, useCategory: true });
      var tlPrev = EK.revenueTimeline(rowsPrev, unit, state.payments, prev);
      evo = evo.map(function (p, i) { return Object.assign(p, { barPrev: tlPrev[i] ? tlPrev[i].revenue : 0, linePrev: tlPrev[i] ? tlPrev[i].invoiceCount : 0 }); });
      var prevTotal = EK.revenueKPIs(rowsPrev, rowsPrev, state.payments, prev).totalRevenue;
      revenueDelta = prevTotal > 0 ? ((kpis.totalRevenue - prevTotal) / prevTotal) * 100 : null;
    }

    var categories = EK.categoryTable(rows);
    var clinics = EK.rankByClinic(rows, state.payments);
    var practitioners = EK.rankByPractitioner(rows, state.payments);
    var histogram = EK.visitHistogram(cust).map(function (h) { return { label: h.label, value: h.count }; });
    var empty = rows.length === 0, catActive = state.categories.length > 0, star = catActive ? ' *' : '';
    var fe = EK.formatEuro, fc = EK.formatEuroCompact, fi = EK.formatInt, fp = EK.formatPercent;

    var kpiCards =
      statCard({ accent: '#E5384F', label: 'Total revenue', value: fc(kpis.totalRevenue), sublabel: fi(kpis.invoiceCount) + ' invoices', delta: revenueDelta != null ? { value: revenueDelta, label: 'vs last year' } : null }) +
      statCard({ accent: '#10B981', label: 'Recurring share', value: fp(kpis.recurringShare), sublabel: 'new ' + fc(kpis.newRevenue) + ' · rec ' + fc(kpis.recurringRevenue) }) +
      statCard({ accent: '#8B5CF6', label: 'Avg ticket', value: fe(kpis.avgInvoice), sublabel: 'avg ' + fe(ck.avgRevenue) + '/customer' }) +
      statCard({ accent: '#FB923C', label: 'Month projection', value: fc(kpis.projection), sublabel: 'working-day estimate' }) +
      statCard({ accent: '#14B8A6', label: 'Revenue variation', value: kpis.variation == null ? '—' : fp(kpis.variation), sublabel: kpis.variation == null ? 'no comparable baseline' : kpis.variationSubtitle }) +
      statCard({ accent: '#6366F1', label: 'Active customers' + star, value: fi(ck.activeInRange), sublabel: catActive ? 'clinic-wide (not by category)' : fi(ck.total) + ' total' }) +
      statCard({ accent: '#F59E0B', label: 'Churn >180d' + star, value: fp(ck.churnRate), sublabel: catActive ? 'clinic-wide' : fi(ck.inactive) + ' inactive' }) +
      statCard({ accent: '#0EA5E9', label: 'Repeat rate' + star, value: fp(ck.repeatRate), sublabel: catActive ? 'clinic-wide' : '>1 visit' });

    el('view').innerHTML =
      '<div class="grid-kpis">' + kpiCards + '</div>' +
      '<div class="grid-5">' +
        chartCard('Revenue evolution', 'revenue (bars) · invoices (line)', 'col-3', empty ? emptyChart() : host('rev-evo')) +
        chartCard('Payment mix', '', 'col-2', kpis.payments.length === 0 ? emptyChart() : host('rev-pay')) +
      '</div>' +
      '<div class="grid-5">' +
        chartCard('New vs recurring revenue', '', 'col-3', empty ? emptyChart() : host('rev-nvr')) +
        chartCard('Visit frequency', 'customers by number of visits', 'col-2', host('rev-vis')) +
      '</div>' +
      '<div class="grid-5">' +
        chartCard('Top categories', 'by product revenue', 'col-2', dataTable(categories, [
          { header: 'Category', render: function (r) { return '<span class="cell-name">' + esc(r.name) + '</span>'; } },
          { header: 'Qty', align: 'right', render: function (r) { return fi(r.qty); } },
          { header: 'Revenue', align: 'right', render: function (r) { return fe(r.revenue); } }
        ])) +
        chartCard('Clinic ranking', 'by revenue', 'col-3', dataTable(clinics, [
          { header: 'Clinic', render: function (r) { return '<span class="cell-name">' + esc(r.name) + '</span>'; } },
          { header: 'Invoices', align: 'right', render: function (r) { return fi(r.count); } },
          { header: 'Revenue', align: 'right', render: function (r) { return fe(r.revenue); } },
          { header: 'Share', align: 'right', width: '160px', render: function (r) { return miniBar(r.share); } }
        ])) +
      '</div>' +
      chartCard('Practitioner leaderboard', 'by revenue', 'mb5', dataTable(practitioners, [
        { header: 'Practitioner', render: function (r) { return '<span class="cell-name">' + esc(r.name) + '</span>'; } },
        { header: 'Invoices', align: 'right', render: function (r) { return fi(r.count); } },
        { header: 'Revenue', align: 'right', render: function (r) { return fe(r.revenue); } },
        { header: 'Share', align: 'right', width: '160px', render: function (r) { return miniBar(r.share, '#6366F1'); } }
      ], { maxRows: 10 }));

    if (!empty) drawQueue.push(function () { C.evolution(el('rev-evo'), evo, { barName: 'Revenue', lineName: 'Invoices', formatBar: fc, formatLine: fi, showPrev: state.compareYoY }); });
    if (kpis.payments.length) drawQueue.push(function () { C.donut(el('rev-pay'), kpis.payments, fe); });
    if (!empty) drawQueue.push(function () { C.multiline(el('rev-nvr'), nvr, { aName: 'New', bName: 'Recurring', aColor: '#E5384F', bColor: '#6366F1', format: fc }); });
    drawQueue.push(function () { C.simplebar(el('rev-vis'), histogram, fi, '#6366F1'); });
  }

  function renderAppointments() {
    var range = EK.resolveRange(state);
    var inRangeA = EK.filterRows(data.appointments, state, { range: range, useCategory: true });
    var scopedNoDate = EK.filterRows(data.appointments, state, { useCategory: true });
    var unit = EK.pickUnit(range.start, range.end);

    var kpis = EK.appointmentKPIs(inRangeA, scopedNoDate);
    var tl = EK.appointmentTimeline(inRangeA, unit, range);
    var evo = tl.map(function (p) { return { label: p.label, bar: p.appointments, line: p.noShow }; });
    var totalDelta = null;
    if (state.compareYoY) {
      var prev = EK.prevYearRange(range);
      var inPrev = EK.filterRows(data.appointments, state, { range: prev, useCategory: true });
      var tlPrev = EK.appointmentTimeline(inPrev, unit, prev);
      evo = evo.map(function (p, i) { return Object.assign(p, { barPrev: tlPrev[i] ? tlPrev[i].appointments : 0, linePrev: tlPrev[i] ? tlPrev[i].noShow : 0 }); });
      var prevTotal = inPrev.reduce(function (s, r) { return s + r.total; }, 0);
      totalDelta = prevTotal > 0 ? ((kpis.total - prevTotal) / prevTotal) * 100 : null;
    }

    var categories = EK.appointmentCategories(inRangeA);
    var clinics = EK.rankByClinicAppt(inRangeA);
    var futureWeeks = EK.futureByWeek(scopedNoDate).map(function (f) { return { label: f.label, value: f.count }; });
    var futureCats = EK.futureCategories(scopedNoDate);
    var empty = inRangeA.length === 0;
    var fi = EK.formatInt, fp = EK.formatPercent;

    var funnel = [
      { label: 'Appointments', value: kpis.total },
      { label: 'Effective (kept)', value: kpis.effective },
      { label: 'Converted to sale', value: kpis.converted }
    ];

    var kpiCards =
      statCard({ accent: '#E5384F', label: 'Appointments', value: fi(kpis.total), sublabel: fi(kpis.effective) + ' effective', delta: totalDelta != null ? { value: totalDelta, label: 'vs last year' } : null }) +
      statCard({ accent: '#10B981', label: 'Conversion rate', value: fp(kpis.conversionRate), sublabel: fi(kpis.converted) + ' converted' }) +
      statCard({ accent: '#0EA5E9', label: 'Same-day conversion', value: fp(kpis.sameDayRate), sublabel: 'booked & sold same day' }) +
      statCard({ accent: '#F59E0B', label: 'No-show rate', value: fp(kpis.noShowRate), sublabel: fi(kpis.noShow) + ' no-shows' }) +
      statCard({ accent: '#8B5CF6', label: 'Cancellation rate', value: fp(kpis.cancellationRate), sublabel: fi(kpis.cancelled) + ' cancelled' }) +
      statCard({ accent: '#6366F1', label: 'New patients share', value: fp(kpis.newShare), sublabel: fi(kpis.newAppt) + ' new' }) +
      statCard({ accent: '#14B8A6', label: 'Avg lead time', value: kpis.avgLeadDays.toFixed(1) + 'd', sublabel: 'booking → appointment' }) +
      statCard({ accent: '#FB923C', label: 'Future appointments', value: fi(kpis.future), sublabel: 'scheduled ahead' });

    el('view').innerHTML =
      '<div class="grid-kpis">' + kpiCards + '</div>' +
      '<div class="grid-5">' +
        chartCard('Conversion funnel', 'appointment → kept → sale', 'col-2', empty ? emptyChart() : funnelHTML(funnel, fi)) +
        chartCard('Appointments evolution', 'effective (bars) · no-shows (line)', 'col-3', empty ? emptyChart() : host('ap-evo')) +
      '</div>' +
      '<div class="grid-5">' +
        chartCard('By category', '', 'col-2', categories.length === 0 ? emptyChart() : host('ap-cat')) +
        chartCard('Clinic ranking', 'appointments & no-show rate', 'col-3', dataTable(clinics, [
          { header: 'Clinic', render: function (r) { return '<span class="cell-name">' + esc(r.name) + '</span>'; } },
          { header: 'Appts', align: 'right', render: function (r) { return fi(r.total); } },
          { header: 'No-show', align: 'right', render: function (r) { return fp(r.noShowRate); } },
          { header: 'Share', align: 'right', width: '160px', render: function (r) { return miniBar(r.share); } }
        ])) +
      '</div>' +
      '<div class="grid-5">' +
        chartCard('Future appointments', 'by week (from today)', 'col-3', futureWeeks.length === 0 ? emptyChart('No future appointments') : host('ap-fweek')) +
        chartCard('Future by category', '', 'col-2', futureCats.length === 0 ? emptyChart('No future appointments') : host('ap-fcat')) +
      '</div>';

    if (!empty) drawQueue.push(function () { C.evolution(el('ap-evo'), evo, { barName: 'Appointments', lineName: 'No-shows', formatBar: fi, formatLine: fi, showPrev: state.compareYoY }); });
    if (categories.length) drawQueue.push(function () { C.donut(el('ap-cat'), categories, fi); });
    if (futureWeeks.length) drawQueue.push(function () { C.simplebar(el('ap-fweek'), futureWeeks, fi, '#0EA5E9'); });
    if (futureCats.length) drawQueue.push(function () { C.donut(el('ap-fcat'), futureCats, fi); });
  }

  // ── Resize → redraw ─────────────────────────────────────────────────────────
  var rzT = null;
  window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(renderView, 160); });

  // ── Boot ────────────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderShell);
  else renderShell();
})();
