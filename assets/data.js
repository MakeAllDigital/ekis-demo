/* ──────────────────────────────────────────────────────────────────────────
   EKIS Analytics — DEMO data generator  (prospect: "Acura Clinics")

   100% SYNTHETIC. No real client data is used anywhere. Clinic names,
   practitioners, categories, customers and every figure are invented here and
   produced deterministically (seeded PRNG keyed by calendar date), so the demo
   tells the same story on every reload while always anchored to "today".

   Produces the same fact shapes the real EKIS client consumes:
     revenue[]      grain: date × clinic × practitioner × category
     customers[]    grain: per customer
     appointments[] grain: date × clinic × practitioner × category (incl. future)
   ────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  // ── Seeded PRNG (deterministic per calendar cell) ───────────────────────
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rngFor() { return mulberry32(hashStr(Array.prototype.join.call(arguments, '|'))); }
  // jitter around 1.0 with amplitude amp, deterministic
  function jit(rng, amp) { return 1 + (rng() * 2 - 1) * amp; }

  // ── Date helpers (local, timezone-stable) ───────────────────────────────
  function pad2(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
  const HISTORY_DAYS = 790;                 // ~26 months of history (YoY-ready)
  const FUTURE_DAYS = 75;                   // future appointments pipeline
  const START = addDays(TODAY, -HISTORY_DAYS);

  // ── Dimensions ──────────────────────────────────────────────────────────
  const CLINICS = [
    { name: 'Acura Amsterdam', size: 1.25, growth: 0.13 },
    { name: 'Acura Rotterdam', size: 1.00, growth: 0.18 },
    { name: 'Acura Utrecht',   size: 0.80, growth: 0.22 },
    { name: 'Acura The Hague', size: 0.62, growth: 0.16 }
  ];

  // Treatment categories (revenue). mix sums to 1.0
  const CATS = [
    { name: 'Injectables',       ticket: 295, mix: 0.20, pay: 'card',    newShare: 0.22 },
    { name: 'Dermal Fillers',    ticket: 540, mix: 0.15, pay: 'card',    newShare: 0.20 },
    { name: 'Laser & IPL',       ticket: 185, mix: 0.16, pay: 'mixed',   newShare: 0.24 },
    { name: 'Skin Treatments',   ticket: 140, mix: 0.17, pay: 'mixed',   newShare: 0.26 },
    { name: 'Body Contouring',   ticket: 430, mix: 0.10, pay: 'finance', newShare: 0.28 },
    { name: 'Hair Removal',      ticket: 110, mix: 0.09, pay: 'debit',   newShare: 0.30 },
    { name: 'Skincare Products', ticket: 75,  mix: 0.08, pay: 'retail',  newShare: 0.12 },
    { name: 'Consultations',     ticket: 55,  mix: 0.05, pay: 'debit',   newShare: 0.45 }
  ];

  // Payment methods (clean English — distinct from any real client's labels)
  const PAYMENT_FIELDS = ['Cash', 'DebitCard', 'CreditCard', 'BankTransfer', 'GiftCard', 'Financing'];
  const PAYMENT_LABELS = {
    Cash: 'Cash', DebitCard: 'Debit Card', CreditCard: 'Credit Card',
    BankTransfer: 'Bank Transfer', GiftCard: 'Gift Card', Financing: 'Financing'
  };
  // Per-profile distribution over [Cash, DebitCard, CreditCard, BankTransfer, GiftCard, Financing]
  const PAY_PROFILES = {
    card:    [0.05, 0.30, 0.40, 0.05, 0.05, 0.15],
    mixed:   [0.10, 0.38, 0.25, 0.07, 0.10, 0.10],
    finance: [0.03, 0.17, 0.25, 0.05, 0.05, 0.45],
    debit:   [0.18, 0.50, 0.15, 0.05, 0.07, 0.05],
    retail:  [0.20, 0.45, 0.20, 0.02, 0.13, 0.00]
  };

  const PRACTITIONERS = [
    { name: 'Dr. Sofia Meijer',    clinic: 'Acura Amsterdam', role: 'doctor',       perf: 1.30 },
    { name: 'Dr. Lucas van Dijk',  clinic: 'Acura Amsterdam', role: 'doctor',       perf: 1.10 },
    { name: 'Lotte Jansen, RN',    clinic: 'Acura Amsterdam', role: 'nurse',        perf: 1.15 },
    { name: 'Maya Patel',          clinic: 'Acura Amsterdam', role: 'aesthetician', perf: 0.95 },
    { name: 'Dr. Daan Bakker',     clinic: 'Acura Rotterdam', role: 'doctor',       perf: 1.22 },
    { name: 'Femke de Vries, RN',  clinic: 'Acura Rotterdam', role: 'nurse',        perf: 1.05 },
    { name: 'Julia Kramer, RN',    clinic: 'Acura Rotterdam', role: 'nurse',        perf: 1.00 },
    { name: 'Noah Smit',           clinic: 'Acura Rotterdam', role: 'aesthetician', perf: 0.90 },
    { name: 'Dr. Emma Visser',     clinic: 'Acura Utrecht',   role: 'doctor',       perf: 1.25 },
    { name: 'Sven Janssen, RN',    clinic: 'Acura Utrecht',   role: 'nurse',        perf: 0.95 },
    { name: 'Isabel Costa',        clinic: 'Acura Utrecht',   role: 'aesthetician', perf: 1.00 },
    { name: 'Dr. Thomas Hofman',   clinic: 'Acura The Hague', role: 'doctor',       perf: 1.12 },
    { name: 'Anouk Vermeer, RN',   clinic: 'Acura The Hague', role: 'nurse',        perf: 1.00 },
    { name: "Liam O'Brien",        clinic: 'Acura The Hague', role: 'aesthetician', perf: 0.85 }
  ];

  const ROLE_CATS = {
    doctor:       ['Injectables', 'Dermal Fillers', 'Body Contouring', 'Consultations'],
    nurse:        ['Injectables', 'Laser & IPL', 'Skin Treatments', 'Hair Removal', 'Consultations'],
    aesthetician: ['Skin Treatments', 'Hair Removal', 'Laser & IPL', 'Skincare Products']
  };

  // Eligible practitioners for (clinic, category)
  const ELIGIBLE = {};
  CLINICS.forEach(function (c) {
    CATS.forEach(function (cat) {
      ELIGIBLE[c.name + '|' + cat.name] = PRACTITIONERS.filter(function (p) {
        return p.clinic === c.name && ROLE_CATS[p.role].indexOf(cat.name) !== -1;
      });
    });
  });

  function pickPractitioner(pool, rng) {
    if (pool.length === 0) return null;
    let tot = 0; for (let i = 0; i < pool.length; i++) tot += pool[i].perf;
    let x = rng() * tot;
    for (let i = 0; i < pool.length; i++) { x -= pool[i].perf; if (x <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }

  // Seasonality: peak ~April & ~November, dip in summer & early January
  function seasonal(d) {
    const doy = (d - new Date(d.getFullYear(), 0, 0)) / 86400000;
    const a = Math.sin((doy / 365) * 2 * Math.PI - 1.2) * 0.12;   // spring/autumn swing
    const b = Math.sin((doy / 365) * 4 * Math.PI) * 0.05;          // secondary ripple
    const summerDip = (d.getMonth() === 7) ? -0.10 : 0;            // August quieter
    const janDip = (d.getMonth() === 0 && d.getDate() < 12) ? -0.18 : 0;
    return 1 + a + b + summerDip + janDip;
  }
  const WEEKDAY = [0, 0.95, 1.06, 1.12, 1.16, 1.05, 0.78]; // Sun..Sat (Sun closed)

  // ── Generate revenue + appointments facts ───────────────────────────────
  const revenue = [];
  const appointments = [];

  for (let off = -HISTORY_DAYS; off <= FUTURE_DAYS; off++) {
    const day = addDays(TODAY, off);
    const dow = day.getDay();
    if (dow === 0) continue;                         // clinics closed Sundays
    const ds = iso(day);
    const isFuture = off > 0;
    const yearsIn = (off + HISTORY_DAYS) / 365;
    const season = seasonal(day);

    for (let ci = 0; ci < CLINICS.length; ci++) {
      const clinic = CLINICS[ci];
      const growth = Math.pow(1 + clinic.growth, yearsIn);
      const rngDay = rngFor(ds, clinic.name);
      const baseInv = clinic.size * 22 * season * WEEKDAY[dow] * growth * jit(rngDay, 0.16);

      // ── Revenue facts (history + today only) ──
      if (!isFuture) {
        const totalInv = Math.max(0, Math.round(baseInv));
        if (totalInv > 0) {
          for (let k = 0; k < CATS.length; k++) {
            const cat = CATS[k];
            const rngCat = rngFor(ds, clinic.name, cat.name);
            let nk = Math.round(totalInv * cat.mix * jit(rngCat, 0.35));
            if (nk <= 0) { if (rngCat() < cat.mix * 0.4) nk = 1; else continue; }

            const pool = ELIGIBLE[clinic.name + '|' + cat.name];
            const pr = pickPractitioner(pool, rngFor(ds, clinic.name, cat.name, 'pr'));
            if (!pr) continue;

            const ticket = cat.ticket * jit(rngCat, 0.10) * (1 + 0.04 * yearsIn); // slight price drift
            const grossRev = nk * ticket;
            const discount = grossRev * (0.02 + rngCat() * 0.05);
            const allocRevenue = grossRev - discount;

            // Payment split
            const prof = PAY_PROFILES[cat.pay];
            const pay = {}; let paySum = 0;
            for (let p = 0; p < PAYMENT_FIELDS.length; p++) {
              const v = allocRevenue * prof[p] * jit(rngFor(ds, clinic.name, cat.name, PAYMENT_FIELDS[p]), 0.25);
              pay[PAYMENT_FIELDS[p]] = v; paySum += v;
            }
            // normalize to allocRevenue
            const scale = paySum > 0 ? allocRevenue / paySum : 0;
            for (let p = 0; p < PAYMENT_FIELDS.length; p++) pay[PAYMENT_FIELDS[p]] = Math.round(pay[PAYMENT_FIELDS[p]] * scale * 100) / 100;

            const allocNew = allocRevenue * cat.newShare * jit(rngCat, 0.20);

            const row = {
              date: ds, clinic: clinic.name, practitioner: pr.name, category: cat.name,
              allocRevenue: Math.round(allocRevenue * 100) / 100,
              allocDiscount: Math.round(discount * 100) / 100,
              allocNew: Math.round(allocNew * 100) / 100,
              allocInvoices: nk,
              productRevenue: Math.round(allocRevenue * 100) / 100,
              qty: nk + Math.round(nk * rngCat() * 0.8),
              lineCount: nk
            };
            for (let p = 0; p < PAYMENT_FIELDS.length; p++) row[PAYMENT_FIELDS[p]] = pay[PAYMENT_FIELDS[p]];
            revenue.push(row);
          }
        }
      }

      // ── Appointment facts (history + future) ──
      const baseAppt = baseInv * 1.42; // more appts than completed sales
      const totalAppt = Math.max(0, Math.round(baseAppt));
      if (totalAppt > 0) {
        for (let k = 0; k < CATS.length; k++) {
          const cat = CATS[k];
          // appointment category set mirrors treatments; add weight to Consultations
          const apptMix = cat.name === 'Consultations' ? 0.14 : cat.mix * 0.9;
          const rngCat = rngFor(ds, clinic.name, cat.name, 'appt');
          let nk = Math.round(totalAppt * apptMix * jit(rngCat, 0.4));
          if (nk <= 0) { if (rngCat() < apptMix * 0.3) nk = 1; else continue; }

          const pool = ELIGIBLE[clinic.name + '|' + cat.name];
          const pr = pickPractitioner(pool, rngFor(ds, clinic.name, cat.name, 'apr'));
          if (!pr) continue;

          const cancelled = Math.round(nk * (isFuture ? 0.04 : (0.08 + rngCat() * 0.06)));
          const effective = Math.max(0, nk - cancelled);
          const noShow = isFuture ? 0 : Math.round(effective * (0.05 + rngCat() * 0.07));
          // conversion rate by category
          const convBase = cat.name === 'Consultations' ? 0.46
            : cat.name === 'Skincare Products' ? 0.62
            : 0.66 + (cat.ticket > 300 ? 0.10 : 0.04);
          const converted = isFuture ? 0 : Math.round((effective - noShow) * Math.min(0.92, convBase) * jit(rngCat, 0.10));
          const convertedSameDay = isFuture ? 0 : Math.round(converted * (0.42 + rngCat() * 0.18));
          const newAppt = Math.round(nk * (0.18 + cat.newShare * 0.4) * jit(rngCat, 0.2));
          const avgLead = (cat.name === 'Consultations' ? 16 : cat.name === 'Follow-up' ? 4 : 10) * jit(rngCat, 0.3)
            + (isFuture ? off * 0.05 : 0);
          const leadCount = nk;
          const leadSum = Math.round(nk * Math.max(1, avgLead));

          appointments.push({
            date: ds, clinic: clinic.name, practitioner: pr.name, category: cat.name,
            total: nk, cancelled: cancelled, noShow: noShow,
            converted: converted, convertedSameDay: convertedSameDay,
            newAppt: newAppt, leadSum: leadSum, leadCount: leadCount
          });
        }
      }
    }
  }

  // ── Generate customers fact ─────────────────────────────────────────────
  const customers = [];
  const todayMs = +TODAY;
  let custSeq = 1;
  CLINICS.forEach(function (clinic, ci) {
    const nCust = Math.round(2100 * clinic.size); // ~ proportional to clinic size
    for (let i = 0; i < nCust; i++) {
      const rng = rngFor('cust', clinic.name, i);
      // first visit somewhere in the window (skewed toward more recent acquisition)
      const acqOff = Math.floor(Math.pow(rng(), 0.75) * HISTORY_DAYS); // 0..HISTORY_DAYS ago bias recent
      const firstDate = addDays(TODAY, -acqOff);
      // visit count: heavy on 1-3, long tail to 11+
      const r = rng();
      let visits;
      if (r < 0.34) visits = 1;
      else if (r < 0.58) visits = 2;
      else if (r < 0.74) visits = 3;
      else if (r < 0.85) visits = 4;
      else if (r < 0.93) visits = 5 + Math.floor(rng() * 3);
      else visits = 8 + Math.floor(rng() * 8);
      // spread of visits across time, last visit between first and today
      const activeSpan = Math.min(acqOff, Math.round(acqOff * (0.3 + rng() * 0.7)));
      const lastOff = Math.max(0, acqOff - activeSpan - (visits === 1 ? Math.floor(rng() * acqOff * 0.3) : 0));
      const lastDate = addDays(TODAY, -lastOff);
      const avgTicket = 180 + rng() * 260;
      const revenueC = Math.round(visits * avgTicket * (0.85 + rng() * 0.4));
      const isNew = (todayMs - +firstDate) <= 365 * 86400000 ? 1 : 0;
      customers.push({
        customerId: 'AC-' + String(100000 + custSeq++),
        firstVisit: iso(firstDate),
        lastVisit: iso(lastDate),
        visits: visits,
        invoices: visits,
        revenue: revenueC,
        isNew: isNew,
        clinic: clinic.name
      });
    }
  });

  // ── Freshness stamp: a few hours ago ────────────────────────────────────
  const updated = new Date(Date.now() - (3 * 3600 + 12 * 60) * 1000);

  window.EKIS_DEMO = {
    clientId: 'acura',
    displayName: 'Acura Clinics',
    lastUpdated: updated.toISOString(),
    PAYMENT_FIELDS: PAYMENT_FIELDS,
    PAYMENT_LABELS: PAYMENT_LABELS,
    revenue: revenue,
    customers: customers,
    appointments: appointments,
    meta: {
      clinics: CLINICS.map(function (c) { return c.name; }),
      categories: CATS.map(function (c) { return c.name; }),
      revenueRows: revenue.length,
      apptRows: appointments.length,
      customerRows: customers.length,
      windowStart: iso(START),
      windowEnd: iso(addDays(TODAY, FUTURE_DAYS))
    }
  };
})();
