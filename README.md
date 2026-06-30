# EKIS Analytics — Demo (Acura Clinics)

Interactive, self-contained demo of the **EKIS Analytics** clinic dashboards,
populated with **100% synthetic sample data** for a fictional prospect,
**Acura Clinics** (an aesthetic clinic group).

**▶ Live demo: https://makealldigital.github.io/ekis-demo/**

> ⚠️ **No real client data.** Every clinic, practitioner, customer, treatment and
> figure is invented and generated in the browser. Nothing here comes from any
> production tenant. The EKIS product source code is **not** in this repository.

## What's inside

A faithful reproduction of the live product (same layout, KPIs, charts and filter
behaviour), running entirely in the browser with no backend:

- **Revenue** and **Appointments** tabs
- Global filters: period (30/60/90d, 1Y, YTD, Custom), **Compare to last year**
  (YoY), Clinic, Practitioner, Category, Payment — all **cross-filtered**
- KPI cards, revenue/appointments evolution (dual-axis bars + line), payment mix,
  new-vs-recurring, conversion funnel, rankings, future-pipeline charts
- All charts are hand-rolled SVG — **no external libraries, no network calls**

## Running it locally

It's fully static. Either **double-click `index.html`**, or serve the folder:

```bash
npx serve .            # or: python -m http.server 8080
```

## Files

| File | Purpose |
|------|---------|
| `index.html` | Page shell + fonts + demo ribbon |
| `assets/styles.css` | EKIS design tokens & components |
| `assets/data.js` | Deterministic synthetic data generator (Acura) |
| `assets/metrics.js` | Vanilla port of the product's metric/filter formulas |
| `assets/charts.js` | SVG charts (bar+line, donut, multi-line, bars) |
| `assets/app.js` | App state, filters, tabs, the two views |

The data is **deterministic** (seeded) but anchored to *today*, so the demo tells
a consistent story on every reload while always looking current.
