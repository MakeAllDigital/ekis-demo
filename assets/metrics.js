/* ──────────────────────────────────────────────────────────────────────────
   EKIS Analytics — DEMO metrics
   Faithful vanilla-JS port of client/src/{lib,metrics}/* (filters, buckets,
   revenue, customers, appointments, format). Same math as the real product so
   the demo behaves identically — only the data underneath is synthetic.
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var PAYMENT_FIELDS = window.EKIS_DEMO.PAYMENT_FIELDS;
  var PAYMENT_LABELS = window.EKIS_DEMO.PAYMENT_LABELS;

  // ── format ──────────────────────────────────────────────────────────────
  var eur0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  var int0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function formatEuro(v) { return eur0.format(Math.round(v || 0)); }
  function formatEuroCompact(v) {
    var n = v || 0;
    if (Math.abs(n) >= 1e6) return '€' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '€' + (n / 1e3).toFixed(1) + 'K';
    return formatEuro(n);
  }
  function formatInt(v) { return int0.format(Math.round(v || 0)); }
  function formatPercent(v, digits) { return (v || 0).toFixed(digits == null ? 1 : digits) + '%'; }
  function relativeFromNow(iso) {
    if (!iso) return 'no data';
    var then = new Date(iso).getTime();
    if (!isFinite(then)) return 'no data';
    var mins = Math.max(0, Math.round((Date.now() - then) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    var hours = Math.round(mins / 60);
    if (hours < 24) return hours + 'h ago';
    return Math.round(hours / 24) + 'd ago';
  }
  function hoursSince(iso) {
    if (!iso) return Infinity;
    var then = new Date(iso).getTime();
    if (!isFinite(then)) return Infinity;
    return (Date.now() - then) / 3.6e6;
  }

  // ── buckets ──────────────────────────────────────────────────────────────
  function pad2(n) { return String(n).padStart(2, '0'); }
  function parseDay(iso) { var p = iso.slice(0, 10).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function pickUnit(startISO, endISO) {
    var days = Math.round((+parseDay(endISO) - +parseDay(startISO)) / 86400000);
    if (days <= 45) return 'day';
    if (days <= 180) return 'week';
    return 'month';
  }
  function weekSunday(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x; }
  function fmtDM(date, withYear) {
    var s = pad2(date.getDate()) + '/' + pad2(date.getMonth() + 1);
    return withYear ? s + '/' + date.getFullYear() : s;
  }
  function bucketOf(iso, unit) {
    var date = parseDay(iso);
    if (unit === 'day') return { key: iso.slice(0, 10), label: pad2(date.getDate()) + '/' + pad2(date.getMonth() + 1) };
    if (unit === 'week') {
      var sunday = weekSunday(date);
      var soy = new Date(sunday.getFullYear(), 0, 1);
      var weekNum = Math.ceil(((+sunday - +soy) / 86400000 + 1) / 7);
      var key = sunday.getFullYear() + '-W' + pad2(weekNum);
      var sat = new Date(sunday); sat.setDate(sat.getDate() + 6);
      var crosses = sunday.getFullYear() !== sat.getFullYear();
      return { key: key, label: fmtDM(sunday, crosses) + ' – ' + fmtDM(sat, crosses) };
    }
    var mk = date.getFullYear() + '-' + pad2(date.getMonth() + 1);
    return { key: mk, label: mk.split('-').reverse().join('/') };
  }
  function enumerateBuckets(startISO, endISO, unit) {
    var out = [], seen = {}, end = parseDay(endISO), d = parseDay(startISO), guard = 0;
    while (d <= end && guard++ < 4000) {
      var iso = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
      var b = bucketOf(iso, unit);
      if (!seen[b.key]) { seen[b.key] = 1; out.push(b); }
      d.setDate(d.getDate() + 1);
    }
    return out;
  }
  function bucketSum(rows, unit, measures) {
    var groups = {};
    for (var i = 0; i < rows.length; i++) {
      var b = bucketOf(rows[i].date, unit);
      var g = groups[b.key];
      if (!g) { g = { key: b.key, label: b.label }; groups[b.key] = g; }
      var m = measures(rows[i]);
      for (var k in m) g[k] = (g[k] || 0) + m[k];
    }
    return Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  }

  // ── filters ────────────────────────────────────────────────────────────
  function toISO(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDaysISO(iso, n) { var p = iso.split('-').map(Number); return toISO(new Date(p[0], p[1] - 1, p[2] + n)); }
  function shiftYears(iso, n) { var p = iso.split('-').map(Number); return toISO(new Date(p[0] + n, p[1] - 1, p[2])); }
  function todayISO() { return toISO(new Date()); }

  var DEFAULT_FILTERS = {
    preset: '365', customStart: '', customEnd: '', compareYoY: false,
    clinic: 'all', practitioners: [], categories: [], payments: []
  };

  function resolveRange(state) {
    var end = state.preset === 'custom' && state.customEnd ? state.customEnd : todayISO();
    var start;
    switch (state.preset) {
      case '30': start = addDaysISO(end, -30); break;
      case '60': start = addDaysISO(end, -60); break;
      case '90': start = addDaysISO(end, -90); break;
      case '365': start = addDaysISO(end, -365); break;
      case 'ytd': start = end.slice(0, 4) + '-01-01'; break;
      case 'custom': start = state.customStart || addDaysISO(end, -365); break;
      default: start = addDaysISO(end, -365);
    }
    return { start: start, end: end };
  }
  function prevYearRange(r) { return { start: shiftYears(r.start, -1), end: shiftYears(r.end, -1) }; }
  function inRange(date, r) { return date >= r.start && date <= r.end; }
  function matchesDims(row, s, useCategory) {
    if (s.clinic !== 'all' && row.clinic !== s.clinic) return false;
    if (s.practitioners.length > 0 && s.practitioners.indexOf(row.practitioner) === -1) return false;
    if (useCategory && s.categories.length > 0) {
      if (!row.category || s.categories.indexOf(row.category) === -1) return false;
    }
    return true;
  }
  function filterRows(rows, state, opts) {
    return rows.filter(function (row) {
      if (opts.range && !inRange(row.date, opts.range)) return false;
      return matchesDims(row, state, opts.useCategory);
    });
  }
  function distinct(values) {
    var set = {}; values.forEach(function (v) { if (v && v !== 'Unknown') set[v] = 1; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'en'); });
  }
  function availableOptions(data, state, tab) {
    var range = resolveRange(state);
    var src = tab === 'revenue' ? data.revenue : data.appointments;
    var inP = function (r) { return inRange(r.date, range); };
    var mClinic = function (r) { return state.clinic === 'all' || r.clinic === state.clinic; };
    var mPract = function (r) { return state.practitioners.length === 0 || state.practitioners.indexOf(r.practitioner) !== -1; };
    var mCat = function (r) { return state.categories.length === 0 || (!!r.category && state.categories.indexOf(r.category) !== -1); };
    return {
      clinics: distinct(src.filter(function (r) { return inP(r) && mPract(r) && mCat(r); }).map(function (r) { return r.clinic; })),
      practitioners: distinct(src.filter(function (r) { return inP(r) && mClinic(r) && mCat(r); }).map(function (r) { return r.practitioner; })),
      categories: distinct(src.filter(function (r) { return inP(r) && mClinic(r) && mPract(r); }).map(function (r) { return r.category || ''; }))
    };
  }

  // ── revenue metrics ──────────────────────────────────────────────────────
  function rev(r, selected) {
    if (selected.length === 0) return r.allocRevenue;
    var s = 0; for (var i = 0; i < selected.length; i++) s += r[selected[i]] || 0; return s;
  }
  function paymentBreakdown(rows, selected) {
    var totals = {}; for (var i = 0; i < PAYMENT_FIELDS.length; i++) totals[PAYMENT_FIELDS[i]] = 0;
    for (var j = 0; j < rows.length; j++) for (var m = 0; m < PAYMENT_FIELDS.length; m++) totals[PAYMENT_FIELDS[m]] += rows[j][PAYMENT_FIELDS[m]] || 0;
    var shown = PAYMENT_FIELDS.filter(function (f) { return totals[f] > 0 && (selected.length === 0 || selected.indexOf(f) !== -1); });
    var total = shown.reduce(function (a, f) { return a + totals[f]; }, 0);
    return shown.map(function (f) {
      return { name: PAYMENT_LABELS[f] || f, amount: Math.round(totals[f] * 100) / 100, percentage: total > 0 ? Math.round((totals[f] / total) * 10000) / 100 : 0 };
    }).sort(function (a, b) { return b.amount - a.amount; });
  }
  function categoryTable(rows) {
    var byCat = {}, total = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i]; if (r.productRevenue <= 0) continue;
      if (!byCat[r.category]) byCat[r.category] = { revenue: 0, qty: 0 };
      byCat[r.category].revenue += r.productRevenue; byCat[r.category].qty += r.qty; total += r.productRevenue;
    }
    return Object.keys(byCat).map(function (name) {
      var v = byCat[name];
      return { name: name, revenue: Math.round(v.revenue), qty: Math.round(v.qty), share: total > 0 ? (v.revenue / total) * 100 : 0 };
    }).sort(function (a, b) { return b.revenue - a.revenue; });
  }
  function rankBy(rows, key, selected) {
    var by = {}, total = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], k = r[key];
      if (!by[k]) by[k] = { revenue: 0, count: 0 };
      var v = rev(r, selected); by[k].revenue += v; by[k].count += r.allocInvoices; total += v;
    }
    return Object.keys(by).map(function (name) {
      var v = by[name];
      return { name: name, revenue: Math.round(v.revenue), count: Math.round(v.count), share: total > 0 ? (v.revenue / total) * 100 : 0 };
    }).sort(function (a, b) { return b.revenue - a.revenue; });
  }
  function computeVariation(rows, selected, range) {
    var byDay = {};
    for (var i = 0; i < rows.length; i++) byDay[rows[i].date] = (byDay[rows[i].date] || 0) + rev(rows[i], selected);
    var keys = Object.keys(byDay);
    if (keys.length === 0) return { value: null, subtitle: '' };
    var start = parseDay(range.start);
    var yesterday = new Date(); yesterday.setHours(0, 0, 0, 0); yesterday.setDate(yesterday.getDate() - 1);
    var end = parseDay(range.end);
    if (+end > +yesterday) end = yesterday;
    if (+end < +start) return { value: null, subtitle: '' };
    var spanDays = Math.round((+end - +start) / 86400000);
    var first = 0, last = 0, subtitle;
    if (spanDays < 55) {
      subtitle = 'first vs last day';
      var days = keys.filter(function (d) { var x = parseDay(d); return x >= start && x <= end; }).sort();
      if (days.length === 0) return { value: null, subtitle: subtitle };
      first = byDay[days[0]] || 0; last = byDay[days[days.length - 1]] || 0;
    } else {
      subtitle = 'first 30 vs last 30 days';
      var f30 = new Date(start); f30.setDate(f30.getDate() + 29);
      var l30 = new Date(end); l30.setDate(l30.getDate() - 29);
      keys.forEach(function (iso) { var d = parseDay(iso), v = byDay[iso]; if (d >= start && d <= f30) first += v; if (d >= l30 && d <= end) last += v; });
    }
    if (first <= 0 || (last > 0 && first < last * 0.02)) return { value: null, subtitle: 'no comparable baseline' };
    return { value: ((last - first) / first) * 100, subtitle: subtitle };
  }
  function computeProjection(rowsAll, selected) {
    var now = new Date();
    var ck = now.getFullYear() + '-' + pad2(now.getMonth() + 1);
    var monthRev = 0, allRev = 0, monthDays = {}, allDays = {};
    for (var i = 0; i < rowsAll.length; i++) {
      var r = rowsAll[i], v = rev(r, selected);
      allRev += v; allDays[r.date] = 1;
      if (r.date.slice(0, 7) === ck) { monthRev += v; monthDays[r.date] = 1; }
    }
    var mdN = Object.keys(monthDays).length;
    if (mdN > 0) {
      var avg = monthRev / mdN, y = now.getFullYear(), m = now.getMonth();
      var dim = new Date(y, m + 1, 0).getDate(), wd = 0;
      for (var d = 1; d <= dim; d++) { var dow = new Date(y, m, d).getDay(); if (dow !== 0 && dow !== 6) wd++; }
      return Math.round(avg * wd);
    }
    var adN = Object.keys(allDays).length;
    return adN > 0 ? Math.round((allRev / adN) * 30) : 0;
  }
  function revenueKPIs(rowsInRange, rowsAll, selected, range) {
    var totalRevenue = 0, invoices = 0, newRev = 0, netTotal = 0;
    for (var i = 0; i < rowsInRange.length; i++) {
      var r = rowsInRange[i];
      totalRevenue += rev(r, selected); invoices += r.allocInvoices; newRev += r.allocNew; netTotal += r.allocRevenue;
    }
    var recurringRevenue = netTotal - newRev;
    var payments = paymentBreakdown(rowsInRange, selected);
    var variation = computeVariation(rowsInRange, selected, range);
    return {
      totalRevenue: totalRevenue, invoiceCount: Math.round(invoices),
      avgInvoice: invoices > 0 ? totalRevenue / invoices : 0,
      newRevenue: newRev, recurringRevenue: recurringRevenue,
      recurringShare: netTotal > 0 ? (recurringRevenue / netTotal) * 100 : 0,
      variation: variation.value, variationSubtitle: variation.subtitle,
      projection: computeProjection(rowsAll, selected),
      topPayment: payments[0] || null, payments: payments
    };
  }
  function revenueTimeline(rows, unit, selected, range) {
    var summed = bucketSum(rows, unit, function (r) {
      return { revenue: rev(r, selected), invoiceCount: r.allocInvoices, newRevenue: r.allocNew, recurringRevenue: r.allocRevenue - r.allocNew };
    });
    var byKey = {}; summed.forEach(function (g) { byKey[g.key] = g; });
    return enumerateBuckets(range.start, range.end, unit).map(function (b) {
      var g = byKey[b.key];
      return {
        label: b.label,
        revenue: Math.round((g && g.revenue) || 0),
        invoiceCount: Math.round((g && g.invoiceCount) || 0),
        newRevenue: Math.round((g && g.newRevenue) || 0),
        recurringRevenue: Math.round((g && g.recurringRevenue) || 0)
      };
    });
  }

  // ── customer metrics ──────────────────────────────────────────────────────
  function daysAgoISO(n) { var d = new Date(); d.setDate(d.getDate() - n); return toISO(d); }
  function scopeCustomers(customers, clinic) { return clinic === 'all' ? customers : customers.filter(function (c) { return c.clinic === clinic; }); }
  function customerKPIs(customers, range) {
    var cutoff = daysAgoISO(180);
    var total = 0, newC = 0, repeat = 0, active = 0, inactive = 0, rv = 0, visits = 0;
    for (var i = 0; i < customers.length; i++) {
      var c = customers[i];
      total++; rv += c.revenue; visits += c.visits;
      if (c.isNew === 1) newC++;
      if (c.visits > 1) repeat++;
      if (c.lastVisit < cutoff) inactive++;
      if (c.lastVisit >= range.start && c.lastVisit <= range.end) active++;
    }
    return {
      total: total, newCustomers: newC, recurringCustomers: total - newC,
      recurringShare: total > 0 ? ((total - newC) / total) * 100 : 0,
      repeatRate: total > 0 ? (repeat / total) * 100 : 0,
      activeInRange: active, inactive: inactive,
      churnRate: total > 0 ? (inactive / total) * 100 : 0,
      avgRevenue: total > 0 ? rv / total : 0, avgVisits: total > 0 ? visits / total : 0
    };
  }
  function visitHistogram(customers) {
    var labels = ['1', '2', '3', '4', '5', '6–10', '11+'], counts = [0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < customers.length; i++) {
      var v = customers[i].visits, idx = v <= 5 ? v - 1 : v <= 10 ? 5 : 6;
      if (idx >= 0) counts[idx]++;
    }
    return labels.map(function (l, i) { return { label: l, count: counts[i] }; });
  }

  // ── appointment metrics ────────────────────────────────────────────────────
  function appointmentKPIs(inRangeRows, scopedNoDate) {
    var total = 0, cancelled = 0, noShow = 0, converted = 0, sameDay = 0, newAppt = 0, leadSum = 0, leadCount = 0;
    for (var i = 0; i < inRangeRows.length; i++) {
      var r = inRangeRows[i];
      total += r.total; cancelled += r.cancelled; noShow += r.noShow;
      converted += r.converted; sameDay += r.convertedSameDay; newAppt += r.newAppt;
      leadSum += r.leadSum; leadCount += r.leadCount;
    }
    var effective = total - cancelled;
    var realized = effective + noShow;
    var t = todayISO(), future = 0;
    for (var j = 0; j < scopedNoDate.length; j++) { var s = scopedNoDate[j]; if (s.date > t) future += s.total - s.cancelled; }
    return {
      total: total, cancelled: cancelled, effective: effective, noShow: noShow,
      noShowRate: realized > 0 ? (noShow / realized) * 100 : 0,
      cancellationRate: total > 0 ? (cancelled / total) * 100 : 0,
      converted: converted, conversionRate: total > 0 ? (converted / total) * 100 : 0,
      sameDayRate: total > 0 ? (sameDay / total) * 100 : 0,
      newAppt: newAppt, newShare: total > 0 ? (newAppt / total) * 100 : 0,
      avgLeadDays: leadCount > 0 ? leadSum / leadCount : 0, future: future
    };
  }
  function appointmentTimeline(inRangeRows, unit, range) {
    var summed = bucketSum(inRangeRows, unit, function (r) { return { appointments: r.total - r.cancelled, noShow: r.noShow, converted: r.converted }; });
    var byKey = {}; summed.forEach(function (g) { byKey[g.key] = g; });
    return enumerateBuckets(range.start, range.end, unit).map(function (b) {
      var g = byKey[b.key];
      return { label: b.label, appointments: (g && g.appointments) || 0, noShow: (g && g.noShow) || 0, converted: (g && g.converted) || 0 };
    });
  }
  function countByCategory(rows) {
    var byCat = {}, total = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], eff = r.total - r.cancelled; if (eff <= 0) continue;
      byCat[r.category] = (byCat[r.category] || 0) + eff; total += eff;
    }
    return Object.keys(byCat).map(function (name) {
      return { name: name, amount: byCat[name], percentage: total > 0 ? Math.round((byCat[name] / total) * 10000) / 100 : 0 };
    }).sort(function (a, b) { return b.amount - a.amount; });
  }
  function appointmentCategories(inRangeRows) { return countByCategory(inRangeRows); }
  function rankByClinicAppt(inRangeRows) {
    var by = {}, grand = 0;
    for (var i = 0; i < inRangeRows.length; i++) {
      var r = inRangeRows[i];
      if (!by[r.clinic]) by[r.clinic] = { total: 0, noShow: 0 };
      by[r.clinic].total += r.total; by[r.clinic].noShow += r.noShow; grand += r.total;
    }
    return Object.keys(by).map(function (name) {
      var v = by[name];
      return { name: name, total: v.total, noShow: v.noShow, noShowRate: v.total > 0 ? (v.noShow / v.total) * 100 : 0, share: grand > 0 ? (v.total / grand) * 100 : 0 };
    }).sort(function (a, b) { return b.total - a.total; });
  }
  function futureByWeek(scopedNoDate) {
    var t = todayISO();
    var future = scopedNoDate.filter(function (r) { return r.date > t; });
    return bucketSum(future, 'week', function (r) { return { count: r.total - r.cancelled }; }).map(function (g) { return { label: g.label, count: g.count }; });
  }
  function futureCategories(scopedNoDate) {
    var t = todayISO();
    return countByCategory(scopedNoDate.filter(function (r) { return r.date > t; }));
  }

  // ── export ────────────────────────────────────────────────────────────────
  window.EK = {
    PAYMENT_FIELDS: PAYMENT_FIELDS, PAYMENT_LABELS: PAYMENT_LABELS, DEFAULT_FILTERS: DEFAULT_FILTERS,
    formatEuro: formatEuro, formatEuroCompact: formatEuroCompact, formatInt: formatInt, formatPercent: formatPercent,
    relativeFromNow: relativeFromNow, hoursSince: hoursSince,
    pickUnit: pickUnit, parseDay: parseDay,
    resolveRange: resolveRange, prevYearRange: prevYearRange, filterRows: filterRows, availableOptions: availableOptions,
    revenueKPIs: revenueKPIs, revenueTimeline: revenueTimeline, paymentBreakdown: paymentBreakdown,
    categoryTable: categoryTable, rankByClinic: function (rows, sel) { return rankBy(rows, 'clinic', sel); },
    rankByPractitioner: function (rows, sel) { return rankBy(rows, 'practitioner', sel); },
    scopeCustomers: scopeCustomers, customerKPIs: customerKPIs, visitHistogram: visitHistogram,
    appointmentKPIs: appointmentKPIs, appointmentTimeline: appointmentTimeline, appointmentCategories: appointmentCategories,
    rankByClinicAppt: rankByClinicAppt, futureByWeek: futureByWeek, futureCategories: futureCategories
  };
})();
