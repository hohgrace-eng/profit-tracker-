/* app.js
 * Builds the screens and wires up the buttons. The maths is in calc.js, saving is in storage.js,
 * business types are in businesses.js, and the glossary words are in glossary.js.
 *
 * Each tab has its own render function (renderBusiness, renderPromo, renderLearn, renderSettings).
 * To add a new tab: add a button + <section> in index.html, add its name to TABS below, write a renderXxx function.
 */
(function () {
  "use strict";

  var C = window.PPCalc;
  var S = window.PPStorage;
  var G = window.PPGlossary.GLOSSARY;
  var B = window.PPBusinesses;

  var data = S.load();
  var TABS = ["business", "menu", "stock", "promo", "learn", "settings"];
  var ui = {
    tab: "business",
    picking: false,         // showing the "what business?" screen even though one is chosen
    entryType: "revenue",   // "revenue" | "cost"
    draft: null,            // what's typed in the add form
    showAll: false,
    chartMode: "period",    // "period" | "running"
    glossFilter: "",
    pendingDelete: null,
    pendingStock: null,     // stock item waiting for a second tap to delete
    viewKey: null,          // start of the period shown in the Transactions list (null = the current one)
    menuEdit: null,         // id of the menu item being edited
    expOpen: null,          // id of the stock item whose expiry date box was opened
    pendingMenu: null,      // id of the menu item waiting for a second tap to delete
    editGoal: false,        // showing the goal form even though a goal is set
    fresh: false            // true right after a tab is drawn, so the chart can animate in once
  };
  var sideEl = null;        // the sticky right-hand panel of the current tab
  var promoSide = null;
  var recBox = null;        // the "best promos for you" card
  var deleteTimer = null;
  var stockTimer = null;

  /* ============================================================
     Tiny helpers
     ============================================================ */

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    node.appendChild(typeof child === "object" ? child : document.createTextNode(String(child)));
  }

  // h("div", {class: "card", onclick: fn}, child1, child2) builds an element.
  // Typed text always goes in as text (never HTML), so it can't inject anything.
  function h(tag, props) {
    var node = document.createElement(tag);
    var value;
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k === "value") value = v;
      else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    if (value !== undefined) node.value = value;
    return node;
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  function sv(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function cur() { return typeof data.settings.currency === "string" ? data.settings.currency : "$"; }
  function money(n) { return C.fmtMoney(n, cur()); }
  function period() { var p = data.settings.period; return p === "day" || p === "month" ? p : "week"; }
  function pw() { return C.periodWord(period()); }
  function biz() { return B.get(data.settings.businessType); }

  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function shortDate(dateStr) {
    var label = C.periodLabel(dateStr, "day");
    return dateStr.slice(0, 4) === String(new Date().getFullYear()) ? label : label + " " + dateStr.slice(0, 4);
  }
  function focusId(id) { var n = document.getElementById(id); if (n) n.focus(); }
  function fill(v) { return v === null || v === undefined ? "" : String(v); }

  // Page heading used at the top of every tab: a title and one friendly line.
  function hello(title, sub, extra) {
    return h("div", { class: "hello" },
      h("div", null, h("h2", { text: title }), sub ? h("p", { class: "hello-sub", text: sub }) : null),
      extra || null);
  }

  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dateParts(str) { var p = String(str).split("-"); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; }
  function niceDate(str) { var t = dateParts(str); return t.d + " " + MONTHS_SHORT[t.m] + " " + t.y; }
  function shortNiceDate(str) { var t = dateParts(str); return t.d + " " + MONTHS_SHORT[t.m]; }

  // The period shown in the Transactions list: the current one unless the student has moved back.
  function currentKey() { return C.periodStart(todayStr(), period()); }
  function viewedKey() { return ui.viewKey && ui.viewKey < currentKey() ? ui.viewKey : currentKey(); }
  function earliestKey() {
    var first = null;
    data.entries.forEach(function (e) { if (C.validDate(e.date) && (first === null || e.date < first)) first = e.date; });
    return first === null ? currentKey() : C.periodStart(first, period());
  }
  function periodTitle(key) {
    var p = period(), isNow = key === currentKey();
    if (p === "day") return isNow ? "Today" : niceDate(key);
    if (p === "week") return isNow ? "This week" : "Week of " + shortNiceDate(key);
    var t = dateParts(key);
    return isNow ? "This month" : MONTHS_LONG[t.m] + " " + t.y;
  }
  function periodRange(key) {
    var p = period();
    if (p === "day") return "";
    var last = C.addDays(C.nextPeriod(key, p), -1);
    return shortNiceDate(key) + " to " + shortNiceDate(last);
  }

  // Small friendly pictures for empty states (drawn in code, coloured by the stylesheet).
  function illo(kind) {
    var svg = sv("svg", { viewBox: "0 0 120 90", class: "illo", "aria-hidden": "true" });
    svg.appendChild(sv("ellipse", { cx: 60, cy: 80, rx: 42, ry: 7, class: "il-shadow" }));
    if (kind === "box") {
      svg.appendChild(sv("path", { d: "M26 38 60 22l34 16v32L60 86 26 70z", class: "il-main" }));
      svg.appendChild(sv("path", { d: "M26 38 60 54l34-16M60 54v32", class: "il-line" }));
      svg.appendChild(sv("circle", { cx: 88, cy: 20, r: 8, class: "il-sun" }));
      svg.appendChild(sv("circle", { cx: 30, cy: 22, r: 4, class: "il-dot" }));
    } else {
      svg.appendChild(sv("rect", { x: 24, y: 52, width: 20, height: 30, rx: 8, class: "il-soft" }));
      svg.appendChild(sv("rect", { x: 50, y: 38, width: 20, height: 44, rx: 8, class: "il-main" }));
      svg.appendChild(sv("rect", { x: 76, y: 20, width: 20, height: 62, rx: 8, class: "il-main2" }));
      svg.appendChild(sv("circle", { cx: 86, cy: 10, r: 7, class: "il-sun" }));
    }
    return svg;
  }

  function emptyState(kind, title, text, action) {
    return h("div", { class: "empty" }, illo(kind), h("h4", { text: title }), h("p", { text: text }), action || null);
  }

  // Small line icons used in lists, stat cards and alerts.
  var ICONS = {
    up: ["M12 19V6M6.5 11.5 12 6l5.5 5.5"],
    down: ["M12 5v13M6.5 12.5 12 18l5.5-5.5"],
    box: ["M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z", "M3.5 8 12 12.5 20.5 8M12 12.5v8"],
    clock: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M12 7.5V12l3 2"],
    out: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M9 9l6 6M15 9l-6 6"],
    wallet: ["M4 7.5h15a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z", "M4 7.5 15 4.5v3", "M16 13.5h.01"],
    alert: ["M12 4 21 19H3z", "M12 10v4M12 16.5v.5"]
  };
  function icon(name) {
    var svg = sv("svg", { viewBox: "0 0 24 24", class: "ico", "aria-hidden": "true" });
    (ICONS[name] || []).forEach(function (d) { svg.appendChild(sv("path", { d: d })); });
    return svg;
  }

  // The latest period compared with the one before it, e.g. this week vs last week.
  function trend() {
    var groups = C.groupByPeriod(data.entries, period());
    if (!groups.length) return null;
    var last = groups[groups.length - 1], prev = groups.length > 1 ? groups[groups.length - 2] : null;
    var current = last.key === C.periodStart(todayStr(), period());
    return { last: last, prev: prev, current: current, diff: prev ? last.profit - prev.profit : null };
  }

  function statusLine() {
    var t = trend();
    if (!t) return "Add a sale or cost to see your profit.";
    var p = t.last.profit;
    var when = t.current ? "this " + pw() : "in the latest " + pw();
    var head = (p >= 0 ? "Profit " : "Loss ") + when + ": " + money(Math.abs(p));
    if (t.diff === null) return head + ".";
    var before = "the previous " + pw();
    if (t.diff > 0) return head + ", up " + money(t.diff) + " from " + before + ".";
    if (t.diff < 0) return head + ", down " + money(Math.abs(t.diff)) + " from " + before + ".";
    return head + ", unchanged from " + before + ".";
  }

  function persist() {
    if (!S.save(data)) {
      qs("#biz-name").textContent = "Unable to save in this browser. Download a backup from Settings.";
    }
  }

  function applyBusiness() {
    var b = biz();
    C.setCategoryLabels(b ? b.categories : null);
  }

  /* ============================================================
     Choosing a business type
     ============================================================ */

  function chooseBusiness(id, name) {
    data.settings.businessType = id;
    if (typeof name === "string" && name.trim()) data.settings.businessName = name.trim();
    data.promo = null; // promo planner restarts with this business's starting numbers and ideas
    ui.picking = false;
    applyBusiness();
    persist();
    route("business");
  }

  function renderPicker() {
    var root = clear(qs("#picker"));
    var nameIn = h("input", { id: "pk-name", type: "text", maxlength: "40", placeholder: "Business name (optional)", "aria-label": "Business name (optional)", value: data.settings.businessName || "" });
    root.appendChild(h("div", { class: "picker" },
      h("div", { class: "picker-top" },
        h("h2", { text: "Choose your business type" }),
        h("p", { class: "hello-sub", text: "This sets the wording, cost categories and promotion ideas used throughout ProfitPal." }),
        h("div", { class: "picker-name" }, nameIn)),
      h("div", { class: "biz-grid" }, B.LIST.map(function (b, i) {
        return h("button", { type: "button", class: "biz-card t" + (i % 5), "data-biz": b.id, onclick: function () { chooseBusiness(b.id, nameIn.value); } },
          h("span", { class: "biz-emoji", "aria-hidden": "true", text: b.emoji }),
          h("span", { class: "biz-label", text: b.label }));
      })),
      h("div", { class: "picker-foot" },
        biz() ? h("button", { type: "button", class: "btn btn-secondary", text: "Back", onclick: function () { ui.picking = false; route(); } }) : null,
        h("button", { type: "button", class: "btn btn-secondary", text: "Load example data", onclick: loadExample }))));
  }

  function loadExample() {
    if (!biz()) data.settings.businessType = "food";
    applyBusiness();
    data.entries = data.entries.concat(S.exampleEntries(todayStr()));
    if (!data.stock.length) data.stock = S.exampleStock();
    data.promo = null;
    ui.picking = false;
    persist();
    route("business");
  }

  /* ============================================================
     Routing and tabs
     ============================================================ */

  function route(tab) {
    var has = !!biz() && !ui.picking;
    qs("#picker").hidden = has;
    qs("#tabs").hidden = !has;
    qs("#biz-chip").hidden = !biz();
    TABS.forEach(function (t) { qs("#tab-" + t).hidden = true; });
    updateHeader();
    if (!has) { renderPicker(); return; }
    applyExpiry();
    showTab(tab || ui.tab);
  }

  function showTab(name, fromClick) {
    if (TABS.indexOf(name) < 0) name = "business";
    ui.tab = name;
    TABS.forEach(function (t) {
      qs("#tab-" + t).hidden = t !== name;
      var btn = qs("#t-" + t);
      btn.setAttribute("aria-selected", String(t === name));
      btn.setAttribute("tabindex", t === name ? "0" : "-1");
    });
    render(name);
    try { if (window.history && history.replaceState) history.replaceState(null, "", "#" + name); } catch (e) { /* ignore */ }
    if (fromClick) window.scrollTo(0, 0);
  }

  function render(name) {
    if (name === "business") renderBusiness();
    else if (name === "menu") renderMenu();
    else if (name === "stock") renderStock();
    else if (name === "promo") renderPromo();
    else if (name === "learn") renderLearn();
    else if (name === "settings") renderSettings();
  }

  function updateHeader() {
    qs("#biz-name").textContent = (data.settings.businessName || "").trim();
    var b = biz(), chip = qs("#biz-chip");
    if (b) chip.textContent = b.label + " ▾";
    var lab = qs("#t-menu-label");
    if (lab) lab.textContent = menuInfo().tab;
  }

  /* ============================================================
     Charts (plain SVG, no libraries)
     ============================================================ */

  function niceTicks(min, max, count) {
    var span = max - min || 1;
    var raw = span / count;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var norm = raw / mag;
    var step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
    var lo = Math.floor(min / step + 1e-9) * step;
    var hi = Math.ceil(max / step - 1e-9) * step;
    var ticks = [];
    for (var v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return { ticks: ticks, lo: lo, hi: hi };
  }

  function axisMoney(v, signed) {
    var abs = Math.abs(v), body;
    if (abs >= 1000) body = cur() + (abs / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k";
    else body = money(abs);
    if (v < 0) return "-" + body;
    return signed && v > 0 ? "+" + body : body;
  }

  function shortLabel(g, p) {
    if (p === "week") return g.label.replace("Wk of ", "");
    if (p === "month") return g.label.slice(0, 3);
    return g.label;
  }

  function emptyChart(message) {
    var svg = sv("svg", { viewBox: "0 0 640 340", role: "img", "aria-label": message });
    [60, 130, 200, 270].forEach(function (y) { svg.appendChild(sv("line", { x1: 20, x2: 620, y1: y, y2: y, class: "grid-line" })); });
    svg.appendChild(sv("text", { x: 320, y: 170, "text-anchor": "middle", class: "empty-text" }, message));
    return svg;
  }

  // A small rounded label drawn on a chart. anchor is "start", "middle" or "end".
  function chartPill(svg, x, y, text, anchor, cls) {
    var w = Math.max(30, text.length * 7.4 + 16), hgt = 24;
    var left = anchor === "end" ? x - w : anchor === "start" ? x : x - w / 2;
    svg.appendChild(sv("rect", { class: "pill-bg " + (cls || ""), x: left, y: y - hgt / 2, width: w, height: hgt, rx: 12 }));
    svg.appendChild(sv("text", { class: "pill-text " + (cls || ""), x: left + w / 2, y: y + 5, "text-anchor": "middle" }, text));
  }

  // Profit per day/week/month. baseGroups (optional) = the same chart without the entry being typed, so typed values show as a dashed preview.
  // plan (optional) = a profit goal: the running-total view shows the path to it, the per-period view shows the pace it needs.
  function buildChart(groups, mode, baseGroups, plan) {
    if (!groups.length) return emptyChart("No data to chart yet");
    var p = period();
    var keep = plan && mode === "running" ? 8 : 12;
    var shown = groups.slice(-keep);
    var offset = groups.length - shown.length;
    var values;
    if (mode === "running") {
      var run = 0;
      values = groups.map(function (g) { run += g.profit; return run; }).slice(offset);
    } else {
      values = shown.map(function (g) { return g.profit; });
    }
    var baseMap = {};
    (baseGroups || []).forEach(function (g) { baseMap[g.key] = g.profit; });

    // Goal pieces
    var active = plan && !plan.reached && !plan.passed;
    var fut = [];
    if (plan && mode === "running" && active && plan.periodsLeft > 0) {
      var step = Math.max(1, Math.ceil(plan.periodsLeft / 8));
      for (var f = step; f < plan.periodsLeft; f += step) fut.push(f);
      fut.push(plan.periodsLeft);
    }
    var showGoalLine = plan && mode === "running";
    var needLine = plan && mode === "period" && active;
    var lastVal = values[values.length - 1];

    var W = 640, H = 340, L = 60, R = 14, T = 18, B_ = 40;
    var ext = [0].concat(values);
    if (showGoalLine) ext.push(plan.amount);
    if (fut.length) ext.push(plan.projected);
    if (needLine) ext.push(plan.neededPerPeriod);
    var min = Math.min.apply(null, ext), max = Math.max.apply(null, ext);
    if (max === min) max = min + 1;
    var nt = niceTicks(min, max, 4);
    var plotW = W - L - R, plotH = H - T - B_;
    function y(v) { return T + ((nt.hi - v) / (nt.hi - nt.lo)) * plotH; }
    var nPast = values.length, n = nPast + fut.length, slot = plotW / n;
    function cx(i) { return L + slot * i + slot / 2; }

    var label = (mode === "running" ? "Running total profit" : "Profit") + " for the last " + nPast + " " + C.plural(nPast, pw()) + ". Latest: " + money(shown[shown.length - 1].profit) + " profit.";
    if (plan) label += " Goal: " + money(plan.amount) + " by " + niceDate(plan.date) + ".";
    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": label });

    svg.appendChild(sv("defs", {}, sv("linearGradient", { id: "runGrad", x1: 0, y1: 0, x2: 0, y2: 1 },
      sv("stop", { offset: "0%", style: "stop-color:var(--chart-green);stop-opacity:.38" }),
      sv("stop", { offset: "100%", style: "stop-color:var(--chart-green);stop-opacity:0" }))));

    nt.ticks.forEach(function (t) {
      svg.appendChild(sv("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? "zero-line" : "grid-line" }));
      svg.appendChild(sv("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", class: "axis-text" }, axisMoney(t)));
    });

    if (mode === "running") {
      var pts = values.map(function (v, i) { return cx(i) + "," + y(v); });
      svg.appendChild(sv("polygon", { class: "run-area", points: cx(0) + "," + y(0) + " " + pts.join(" ") + " " + cx(nPast - 1) + "," + y(0) }));
      svg.appendChild(sv("polyline", { class: "run-line", points: pts.join(" ") }));
      values.forEach(function (v, i) {
        svg.appendChild(sv("circle", { class: "run-dot" + (i === nPast - 1 ? " latest" : ""), cx: cx(i), cy: y(v), r: i === nPast - 1 ? 6 : 4 }, sv("title", {}, shown[i].label + ": " + money(v))));
      });
    } else {
      var barW = Math.min(44, slot * 0.6);
      values.forEach(function (v, i) {
        var top = Math.min(y(v), y(0)), hgt = Math.max(Math.abs(y(v) - y(0)), v === 0 ? 2 : 1);
        var isPreview = baseGroups && baseMap[shown[i].key] !== shown[i].profit;
        svg.appendChild(sv("rect", { class: (v >= 0 ? "bar-pos" : "bar-neg") + (i === nPast - 1 ? " bar-latest" : "") + (isPreview ? " bar-preview" : ""), x: cx(i) - barW / 2, y: top, width: barW, height: hgt, rx: Math.min(9, barW / 2, hgt / 2 + 1) },
          sv("title", {}, shown[i].label + ": " + money(v) + " profit")));
      });
    }

    // Goal: dashed line at the goal amount, the path needed to reach it, and where your recent pace leads.
    if (showGoalLine) {
      svg.appendChild(sv("line", { class: "goal-line", x1: L, x2: W - R, y1: y(plan.amount), y2: y(plan.amount) }));
      if (fut.length) {
        var x0 = cx(nPast - 1), x1 = cx(n - 1);
        svg.appendChild(sv("line", { class: "goal-proj", x1: x0, y1: y(lastVal), x2: x1, y2: y(plan.projected) }));
        svg.appendChild(sv("line", { class: "goal-path", x1: x0, y1: y(lastVal), x2: x1, y2: y(plan.amount) }));
        svg.appendChild(sv("circle", { class: "goal-dot", cx: x1, cy: y(plan.amount), r: 6 }, sv("title", {}, "Goal: " + money(plan.amount) + " by " + niceDate(plan.date))));
      }
      chartPill(svg, L + 6, y(plan.amount) - 16 < T - 2 ? y(plan.amount) + 16 : y(plan.amount) - 16, (plan.reached ? "Goal reached: " : "Goal: ") + money(plan.amount), "start", "goal");
    }
    if (needLine) {
      svg.appendChild(sv("line", { class: "goal-line", x1: L, x2: W - R, y1: y(plan.neededPerPeriod), y2: y(plan.neededPerPeriod) }));
      chartPill(svg, W - R - 4, y(plan.neededPerPeriod) - 16 < T - 2 ? y(plan.neededPerPeriod) + 16 : y(plan.neededPerPeriod) - 16, "Needed per " + pw() + ": " + money(plan.neededPerPeriod), "end", "goal");
    }

    shown.forEach(function (g, i) {
      svg.appendChild(sv("text", { x: cx(i), y: H - B_ + 18, "text-anchor": "middle", class: "axis-text" }, shortLabel(g, p)));
    });
    fut.forEach(function (k, j) {
      var key = plan.futureKeys[k - 1];
      svg.appendChild(sv("text", { x: cx(nPast + j), y: H - B_ + 18, "text-anchor": "middle", class: "axis-text future" }, shortLabel({ label: C.periodLabel(key, p), key: key }, p)));
    });
    return svg;
  }

  // Promo chart: each promo is a line. X = extra sales you manage to win, Y = profit compared with not running the promo.
  // Where a line crosses zero is the break-even point.
  function buildPromoChart(results, normalSales) {
    var W = 640, H = 340, L = 66, R = 18, T = 22, B_ = 54;
    var items = [];
    results.forEach(function (r, i) {
      if (!r.error && r.line) items.push({ i: i, r: r, line: r.line, be: C.breakEvenX(r.line) });
    });
    if (!items.length) return emptyChart("Enter your numbers to see the chart");

    var bes = items.filter(function (x) { return x.be !== null; }).map(function (x) { return x.be; });
    // The x-axis always reaches at least your normal sales, so a bigger discount visibly pushes the break-even dot to the right.
    var xmax = Math.max(5, normalSales > 0 ? normalSales : 10, bes.length ? Math.max.apply(null, bes) * 1.15 : 0);
    var xt = niceTicks(0, xmax, 5);
    xmax = xt.hi;

    var ys = [0];
    items.forEach(function (x) { ys.push(x.line.intercept, x.line.intercept + x.line.slope * xmax); });
    var ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    if (ymax === ymin) ymax = ymin + 1;
    var yt = niceTicks(ymin, ymax, 4);

    var plotW = W - L - R, plotH = H - T - B_;
    function X(v) { return L + (v / xmax) * plotW; }
    function Y(v) { return T + ((yt.hi - v) / (yt.hi - yt.lo)) * plotH; }

    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": "Chart of profit compared with no promotion, against extra " + biz().items + " sold per " + pw() + ". Each line crosses zero at that promotion's break-even point." });

    yt.ticks.forEach(function (t) {
      svg.appendChild(sv("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), class: t === 0 ? "zero-line" : "grid-line" }));
      svg.appendChild(sv("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end", class: "axis-text" }, axisMoney(t, true)));
    });
    xt.ticks.forEach(function (t) {
      svg.appendChild(sv("text", { x: X(t), y: H - B_ + 18, "text-anchor": "middle", class: "axis-text" }, String(Math.round(t))));
    });
    var kinds = items.map(function (x) { return x.r.type; });
    var axisTitle = kinds.every(function (k) { return k === "subscription"; }) ? "New subscribers won"
      : kinds.every(function (k) { return k === "sample"; }) ? "New customers won"
      : "Extra " + biz().items + " sold per " + pw();
    svg.appendChild(sv("text", { x: L + plotW / 2, y: H - 8, "text-anchor": "middle", class: "axis-title" }, axisTitle));
    svg.appendChild(sv("text", { x: 14, y: T + plotH / 2, "text-anchor": "middle", class: "axis-title", transform: "rotate(-90 14 " + (T + plotH / 2) + ")" }, "Profit change vs. no promotion"));

    items.forEach(function (x) {
      svg.appendChild(sv("line", { class: "pl c" + x.i + (x.be === null ? " never" : ""),
        x1: X(0), y1: Y(x.line.intercept), x2: X(xmax), y2: Y(x.line.intercept + x.line.slope * xmax) }));
    });
    // Break-even dots, each with a label in a rounded tag above and to the left of the dot.
    // Lines rise to the right, so the area up-left of a dot is free of its own line. Tags are staggered so they never overlap each other.
    var placed = [];
    items.filter(function (x) { return x.be !== null && x.be > 0; })
      .sort(function (a, b) { return a.be - b.be; })
      .forEach(function (x) {
        var text = String(Math.ceil(x.be - 1e-9));
        var dx = X(x.be), dy = Y(0);
        var w = Math.max(34, text.length * 10 + 20), hgt = 28;
        var left = Math.min(Math.max(dx - w + 10, L + 2), W - R - w - 2);
        var top = dy - 18 - hgt;
        var tries = 0;
        function clash(t) {
          return placed.some(function (q) { return left < q.l + q.w + 4 && left + w + 4 > q.l && t < q.t + q.h + 4 && t + hgt + 4 > q.t; });
        }
        while (clash(top) && tries < 4) { top -= hgt + 6; tries++; }
        if (top < T) top = dy + 18; // no room above: put it below the zero line instead
        placed.push({ l: left, t: top, w: w, h: hgt });
        var above = top < dy;
        svg.appendChild(sv("line", { class: "pd-leader c" + x.i, x1: dx, y1: dy, x2: Math.min(Math.max(dx, left + 12), left + w - 12), y2: above ? top + hgt : top }));
        svg.appendChild(sv("circle", { class: "pd c" + x.i, cx: dx, cy: dy, r: 7 }));
        svg.appendChild(sv("rect", { class: "pd-pill c" + x.i, x: left, y: top, width: w, height: hgt, rx: 14 }));
        svg.appendChild(sv("text", { class: "pd-label", x: left + w / 2, y: top + hgt / 2 + 6, "text-anchor": "middle" }, text));
      });
    return svg;
  }

  // Plain-language note under the promotion chart.
  function makeExplain(cls) {
    return h("div", { class: cls },
      h("p", null, h("strong", { class: "basically", text: "Basically:" }), " Break-even by Promotion shows how many extra sales a promotion needs before it pays for itself."),
      h("ul", null,
        h("li", null, "Each dot is a promotion's break-even point. The further left the dot, the easier it is to break even and the safer the promotion."),
        h("li", null, "Risk levels under each promotion range from ", h("strong", { text: "Low risk" }), " to ", h("strong", { text: "Very high risk" }),
          ". They compare the extra sales needed with your normal sales: up to 10% more is low, up to 30% moderate, up to 75% high, and anything above that is very high."),
        h("li", null, h("strong", { text: "Loses money" }), " means the promotion cannot break even at your current numbers, however many extra sales you make.")));
  }

  function figure(svg) { return h("figure", { class: "chart" }, svg); }

  /* ============================================================
     TAB 1: My business  (inputs left, live chart right)
     ============================================================ */

  function draft() {
    if (!ui.draft) ui.draft = { date: todayStr(), amount: "", category: "materials", qty: "", stockId: "", menuId: "" };
    return ui.draft;
  }

  function previewEntry() {
    var d = draft(), a = parseFloat(d.amount);
    if (!C.validDate(d.date) || !isFinite(a) || a <= 0) return null;
    var isRev = ui.entryType === "revenue";
    return { date: d.date, type: ui.entryType, category: isRev ? "sales" : d.category, amount: a };
  }

  function stockAlert() {
    var sale = data.stock.filter(function (it) { return it.kind !== "supply"; });
    var attention = sale.filter(function (it) { return C.stockStatus(it) !== "ok"; });
    var soon = (biz() && biz().perishable) ? sale.filter(function (it) { return it.expires && it.qty > 0 && daysUntil(it.expires) <= 2 && C.stockStatus(it) === "ok"; }) : [];
    attention = attention.concat(soon);
    var supplies = data.stock.filter(function (it) { return it.kind === "supply" && C.stockStatus(it) !== "ok"; });
    var list = attention.length ? attention : supplies;
    if (!list.length) return null;
    var names = list.slice(0, 3).map(function (it) { return it.name; }).join(", ") + (list.length > 3 ? " and " + (list.length - 3) + " more" : "");
    var title = attention.length
      ? (attention.length === 1 ? "1 item needs attention" : attention.length + " items need attention")
      : (supplies.length === 1 ? "1 supply to reorder" : supplies.length + " supplies to reorder");
    return h("div", { class: "alert-card" },
      h("span", { class: "alert-ico" }, icon("alert")),
      h("div", { class: "alert-text" }, h("strong", { text: title }), h("span", { text: names })),
      h("button", { type: "button", class: "btn btn-small btn-secondary", text: "View stock", onclick: function () { showTab("stock", true); } }));
  }

  function renderBusiness() {
    var root = clear(qs("#tab-business"));
    ui.fresh = true;
    root.appendChild(h("div", { class: "hello hello-home" },
      h("div", null,
        h("h2", { text: "Overview" }),
        h("p", { class: "hello-sub", id: "status-line", text: statusLine() }))));
    var left = h("div", { class: "col" });
    sideEl = h("aside", { class: "side", "aria-label": "Profit summary" });
    root.appendChild(h("div", { class: "layout" }, left, sideEl));
    var alert = stockAlert();
    if (alert) left.appendChild(alert);
    left.appendChild(entryCard());
    left.appendChild(h("div", { class: "card", id: "goal-card" }));
    var recent = h("div", { class: "card", id: "recent-card" });
    left.appendChild(recent);
    left.appendChild(h("div", { class: "card", id: "costs-card" }));
    fillGoal(qs("#goal-card"));
    fillRecent(recent);
    fillCosts(qs("#costs-card"));
    renderSide();
  }

  /* ---------- Optional profit goal ---------- */

  function fillGoal(card) {
    if (!card) return;
    clear(card);
    var goal = data.goal;
    card.appendChild(h("div", { class: "card-head" }, h("h3", { text: "Profit goal" }), h("span", { class: "count-badge", text: "Optional" })));

    if (!goal || ui.editGoal) {
      var errorEl = h("p", { class: "error", id: "goal-error", role: "alert" });
      var amountIn = h("input", { id: "g-amount", type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: "0", value: goal ? goal.amount : "" });
      var dateIn = h("input", { id: "g-date", type: "date", min: todayStr(), value: goal ? goal.date : "" });
      card.appendChild(h("form", { novalidate: true, onsubmit: function (ev) {
          ev.preventDefault();
          var amount = parseFloat(amountIn.value);
          if (!isFinite(amount) || amount <= 0) { errorEl.textContent = "Enter a goal amount greater than 0."; amountIn.focus(); return; }
          if (!C.validDate(dateIn.value) || dateIn.value < todayStr()) { errorEl.textContent = "Choose a date that is today or later."; dateIn.focus(); return; }
          data.goal = { amount: Math.round(amount * 100) / 100, date: dateIn.value };
          ui.editGoal = false;
          ui.chartMode = "running";
          persist();
          renderBusiness();
        } },
        h("p", { class: "muted small", text: "Set a profit target and a date. The chart shows the path needed to reach it." }),
        h("div", { class: "grid-2" },
          h("div", { class: "field" }, h("label", { for: "g-amount", text: "Goal profit" }), h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), amountIn)),
          h("div", { class: "field" }, h("label", { for: "g-date", text: "Reach it by" }), dateIn)),
        errorEl,
        h("div", { class: "btn-row", style: "margin-top:0" },
          h("button", { type: "submit", class: "btn", text: goal ? "Save goal" : "Set goal" }),
          goal ? h("button", { type: "button", class: "btn btn-secondary", text: "Cancel", onclick: function () { ui.editGoal = false; fillGoal(card); } }) : null)));
      return;
    }

    var plan = C.goalPlan(data.entries, period(), goal, todayStr());
    var pct = Math.max(0, Math.min(100, (plan.current / plan.amount) * 100));
    var chip;
    if (plan.reached) chip = h("span", { class: "status ok", text: "Goal reached" });
    else if (plan.passed) chip = h("span", { class: "status out", text: "Date passed" });
    else chip = h("span", { class: "status " + (plan.onTrack ? "ok" : "low"), text: plan.onTrack ? "On track" : "Behind pace" });

    card.appendChild(h("div", { class: "goal-top" },
      h("div", null, h("strong", { class: "goal-amt", text: money(plan.current) }), h("span", { class: "muted", text: " of " + money(plan.amount) })),
      chip));
    card.appendChild(h("div", { class: "progress" + (plan.reached ? " done" : ""), role: "img", "aria-label": Math.floor(pct) + " percent of the goal" }, h("div", { style: "width:" + pct + "%" })));
    var facts = [];
    var left = plan.periodsLeft > 0 ? plan.periodsLeft + " " + C.plural(plan.periodsLeft, pw()) + " left" : (plan.passed ? "target date has passed" : "ends this " + pw());
    facts.push("Target date: " + niceDate(plan.date) + " (" + left + ")");
    if (plan.reached) {
      facts.push("You are " + money(plan.current - plan.amount) + " above the goal.");
    } else {
      facts.push(plan.passed ? money(plan.remaining) + " short of the goal." : "Needed: " + money(plan.neededPerPeriod) + (plan.periodsLeft > 0 ? " per " + pw() + " from now." : " before the " + pw() + " ends."));
      if (!plan.passed && plan.periodsLeft > 0) facts.push("At your recent pace of " + money(plan.recentAvg) + " per " + pw() + ", you would reach about " + money(plan.projected) + " by then.");
    }
    card.appendChild(h("ul", { class: "goal-facts" }, facts.map(function (f) { return h("li", { text: f }); })));
    card.appendChild(h("div", { class: "btn-row" },
      h("button", { type: "button", class: "btn btn-secondary btn-small", id: "goal-edit", text: "Edit goal", onclick: function () { ui.editGoal = true; fillGoal(card); } }),
      h("button", { type: "button", class: "btn btn-secondary btn-small", id: "goal-clear", text: "Clear goal", onclick: function () { data.goal = null; ui.editGoal = false; persist(); renderBusiness(); } })));
  }

  function entryCard() {
    var d = draft();
    var isRev = ui.entryType === "revenue";
    var b = biz();
    var errorEl = h("p", { class: "error", id: "form-error", role: "alert" });

    function typeBtn(type, id, label) {
      return h("button", { type: "button", id: id, "aria-pressed": String(ui.entryType === type), text: label,
        onclick: function () { ui.entryType = type; renderBusiness(); focusId(id); } });
    }
    var seg = h("div", { class: "seg seg-wide", role: "group", "aria-label": "Transaction type" },
      typeBtn("revenue", "seg-revenue", "Record a sale"), typeBtn("cost", "seg-cost", "Record a cost"));

    function live(key) { return function (e) { d[key] = e.target.value; renderSide(); }; }

    var dateIn = h("input", { id: "f-date", type: "date", value: d.date, oninput: live("date") });
    var amountIn = h("input", { id: "f-amount", type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: "0", value: d.amount, oninput: live("amount") });

    var extra;
    if (isRev) {
      extra = h("div", { class: "field" },
        h("label", { for: "f-qty" }, "Number of " + b.items + " sold ", h("span", { class: "opt", text: "(optional)" })),
        h("input", { id: "f-qty", type: "number", inputmode: "numeric", min: "0", step: "1", placeholder: "0", value: d.qty, oninput: function (e) { d.qty = e.target.value; } }));
    } else {
      var catSel = h("select", { id: "f-cat", value: d.category, onchange: live("category") },
        C.COST_CATEGORIES.map(function (c) { return h("option", { value: c.id, text: c.label }); }));
      extra = h("div", { class: "field" }, h("label", { for: "f-cat", text: "Category" }), catSel);
    }

    var menuField = null, minfo = menuInfo();
    if (isRev && data.menu.length) {
      menuField = h("div", { class: "field" },
        h("label", { for: "f-menu" }, ({ products: "Menu item", classes: "Class", services: "Service" })[minfo.kind] + " ", h("span", { class: "opt", text: "(optional)" })),
        h("select", { id: "f-menu", value: d.menuId || "", onchange: function (e) { d.menuId = e.target.value; } },
          h("option", { value: "", text: "Not linked to an item" }),
          data.menu.map(function (m) { return h("option", { value: m.id, text: m.name + " (" + money(m.price) + ")" }); })));
    }
    var saleStock = data.stock.filter(function (it) { return it.kind !== "supply"; });
    var stockField = null;
    if (isRev && saleStock.length) {
      stockField = h("div", { class: "field" },
        h("label", { for: "f-stock" }, "Deduct from stock ", h("span", { class: "opt", text: "(optional)" })),
        h("select", { id: "f-stock", value: d.stockId || "", onchange: function (e) { d.stockId = e.target.value; } },
          h("option", { value: "", text: "Don't change stock" }),
          saleStock.map(function (it) { return h("option", { value: it.id, text: it.name + " (" + it.qty + " in stock)" }); })));
    }

    var form = h("form", { novalidate: true, onsubmit: submitEntry },
      h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "f-date", text: "Date" }), dateIn),
        h("div", { class: "field" },
          h("label", { for: "f-amount", text: isRev ? "Sale amount" : "Cost amount" }),
          h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), amountIn))),
      extra,
      menuField,
      stockField,
      errorEl,
      h("button", { type: "submit", class: "btn", text: isRev ? "Add sale" : "Add cost" }));

    return h("div", { class: "card" }, seg, h("div", { style: "height:14px" }), form);
  }

  function submitEntry(ev) {
    ev.preventDefault();
    var d = draft(), isRev = ui.entryType === "revenue";
    var errorEl = qs("#form-error");
    var amount = parseFloat(d.amount);
    var err = null, target = null;
    if (!C.validDate(d.date)) { err = "Choose a date."; target = "f-date"; }
    else if (!isFinite(amount) || amount <= 0) { err = "Enter an amount greater than 0."; target = "f-amount"; }
    else if (isRev && d.qty !== "" && !(parseFloat(d.qty) > 0)) { err = "Quantity must be greater than 0."; target = "f-qty"; }
    else if (isRev && d.stockId && d.qty === "") { err = "Enter the quantity sold so stock can be updated."; target = "f-qty"; }
    if (err) { errorEl.textContent = err; focusId(target); return; }

    var entry = { id: S.newId(), date: d.date, type: ui.entryType, category: isRev ? "sales" : d.category, amount: Math.round(amount * 100) / 100, note: "" };
    if (isRev && d.qty !== "") entry.qty = Math.max(1, Math.round(parseFloat(d.qty)));
    if (isRev && d.menuId && data.menu.some(function (m) { return m.id === d.menuId; })) entry.menuId = d.menuId;
    if (isRev && d.stockId && entry.qty) {
      var used = data.stock.filter(function (it) { return it.id === d.stockId; })[0];
      if (used) { used.qty = Math.max(0, used.qty - entry.qty); entry.note = used.name; }
    }
    if (isRev && entry.menuId && !entry.note) entry.note = data.menu.filter(function (m) { return m.id === entry.menuId; })[0].name;
    data.entries.push(entry);
    persist();
    d.amount = ""; d.qty = "";
    renderBusiness();
    focusId("f-amount");
  }

  function sortedEntries() {
    return data.entries
      .map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return a.e.date !== b.e.date ? (a.e.date < b.e.date ? 1 : -1) : b.i - a.i; })
      .map(function (x) { return x.e; });
  }

  function fillRecent(card) {
    clear(card);
    var p = period(), key = viewedKey();
    var all = sortedEntries();
    var list = all.filter(function (e) { return C.validDate(e.date) && C.periodStart(e.date, p) === key; });
    var LIMIT = 8;
    var shown = ui.showAll ? list : list.slice(0, LIMIT);
    card.appendChild(h("div", { class: "card-head" },
      h("h3", { text: "Transactions" }),
      list.length ? h("span", { class: "count-badge", text: String(list.length) }) : null));

    var atStart = key <= earliestKey(), atEnd = key >= currentKey();
    function go(dir) {
      ui.viewKey = dir < 0 ? C.previousPeriod(key, p) : C.nextPeriod(key, p);
      ui.showAll = false;
      fillRecent(card);
    }
    var range = periodRange(key);
    card.appendChild(h("div", { class: "period-nav" },
      h("button", { type: "button", class: "nav-btn", id: "period-prev", "aria-label": "Previous " + pw(), text: "‹", disabled: atStart, onclick: function () { go(-1); } }),
      h("div", { class: "period-title" }, h("strong", { id: "period-title", text: periodTitle(key) }), range ? h("span", { text: range }) : null),
      h("button", { type: "button", class: "nav-btn", id: "period-next", "aria-label": "Next " + pw(), text: "›", disabled: atEnd, onclick: function () { go(1); } })));

    if (!all.length) { card.appendChild(emptyState("bars", "No transactions yet", "Sales and costs you record will appear here.")); return; }
    if (!list.length) { card.appendChild(emptyState("bars", "No transactions " + (key === currentKey() ? "in this " + pw() : "in this period"), "Use the arrows to view other " + pw() + "s.")); return; }

    var rev = 0, cost = 0;
    list.forEach(function (e) { if (e.type === "revenue") rev += C.num(e.amount); else cost += C.num(e.amount); });
    card.appendChild(h("div", { class: "period-sum" },
      h("span", null, "Sales ", h("strong", { text: money(rev) })),
      h("span", null, "Costs ", h("strong", { text: money(cost) })),
      h("span", null, "Profit ", h("strong", { class: rev - cost >= 0 ? "pos-text" : "neg-text", text: money(rev - cost) }))));
    card.appendChild(h("ul", { class: "entries" }, shown.map(entryRow)));
    if (list.length > LIMIT) {
      card.appendChild(h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: ui.showAll ? "Show fewer" : "Show all " + list.length,
          onclick: function () { ui.showAll = !ui.showAll; fillRecent(card); } })));
    }
  }

  function entryRow(e) {
    var isRev = e.type === "revenue";
    var itemsWord = biz() ? biz().items : "items";
    var title = isRev ? "Sale" + (e.qty ? " · " + e.qty + " " + (e.qty === 1 ? biz().item : itemsWord) : "") : C.catInfo(e.category).label;
    var pending = ui.pendingDelete === e.id;
    return h("li", { class: "entry" },
      h("span", { class: "entry-ico " + (isRev ? "rev" : "cost"), "aria-hidden": "true" }, icon(isRev ? "up" : "down")),
      h("div", { class: "entry-main" },
        h("div", { class: "entry-title", text: title }),
        h("div", { class: "entry-sub", text: shortDate(e.date) + (e.note ? " · " + e.note : "") })),
      h("div", { class: "entry-amt " + (isRev ? "pos" : "neg"), text: (isRev ? "+" : "−") + money(C.num(e.amount)) }),
      h("button", { type: "button", class: "icon-btn" + (pending ? " confirm" : ""), "aria-label": pending ? "Confirm delete" : "Delete this entry",
        text: pending ? "Delete?" : "✕", onclick: function () { askDelete(e.id); } }));
  }

  // First click asks "Delete?", second click within 3 seconds deletes.
  function askDelete(id) {
    clearTimeout(deleteTimer);
    if (ui.pendingDelete === id) {
      ui.pendingDelete = null;
      data.entries = data.entries.filter(function (e) { return e.id !== id; });
      persist();
      refreshBusiness();
      return;
    }
    ui.pendingDelete = id;
    fillRecent(qs("#recent-card"));
    deleteTimer = setTimeout(function () { ui.pendingDelete = null; var c = qs("#recent-card"); if (c) fillRecent(c); }, 3000);
  }

  function refreshBusiness() {
    fillGoal(qs("#goal-card"));
    fillRecent(qs("#recent-card"));
    fillCosts(qs("#costs-card"));
    renderSide();
  }

  function fillCosts(card) {
    clear(card);
    var cats = C.costByCategory(data.entries);
    card.appendChild(h("div", { class: "card-head" }, h("h3", { text: "Costs by category" })));
    if (!cats.length) { card.appendChild(emptyState("bars", "No costs recorded", "Your costs will be broken down by category here.")); return; }
    card.appendChild(h("div", { class: "bars" }, cats.map(function (c, i) {
      return h("div", null,
        h("div", { class: "bar-row-top" },
          h("span", { class: "bar-name" }, h("i", { class: "dot k" + (i % 6) }), c.label),
          h("strong", { text: money(c.amount) + " · " + C.fmtPct(c.pct) })),
        h("div", { class: "bar-track" }, h("div", { class: "bar-fill k" + (i % 6), style: "width:" + Math.max(2, c.pct) + "%" })));
    })));
    card.appendChild(h("div", { class: "tips", id: "cost-tips" },
      h("h4", { text: "Ways to reduce costs" }),
      h("ul", { class: "tip-list" }, cats.slice(0, 2).map(function (c) {
        return h("li", null, h("strong", { text: c.label + " (" + C.fmtPct(c.pct) + " of costs)" }), h("span", { text: B.costTip(biz(), c.id) }));
      }))));
  }

  function setPeriod(p) {
    if (p === data.settings.period) return;
    data.settings.period = p;
    ui.viewKey = null;
    if (data.promo) {
      var sug = C.suggestFromTracker(data.entries, p);
      if (sug.baseline !== null) data.promo.basics.baseline = String(sug.baseline);
    }
    persist();
    render(ui.tab);
  }

  function periodSeg(small) {
    var opts = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]];
    return h("div", { class: "seg" + (small ? " seg-small" : ""), role: "group", "aria-label": "Group by" },
      opts.map(function (o) {
        return h("button", { type: "button", "aria-pressed": String(period() === o[0]), text: o[1], onclick: function () { setPeriod(o[0]); } });
      }));
  }

  function mini(label, value) {
    return h("div", { class: "mini" }, h("div", { class: "mini-label", text: label }), h("div", { class: "mini-value", text: value }));
  }

  // Adds empty periods up to the current one, so a goal path starts from today even if nothing was recorded recently.
  function extendToToday(groups) {
    if (!groups.length) return groups;
    var out = groups.slice(), key = out[out.length - 1].key, today = currentKey(), guard = 0;
    while (key < today && guard < 400) {
      key = C.nextPeriod(key, period());
      out.push({ key: key, label: C.periodLabel(key, period()), revenue: 0, cost: 0, profit: 0 });
      guard++;
    }
    return out;
  }

  // The right-hand panel. Rebuilt on every keystroke so it always matches what's typed.
  function renderSide() {
    if (!sideEl) return;
    clear(sideEl);
    var prev = previewEntry();
    var withPrev = prev ? data.entries.concat([prev]) : data.entries;
    var k = C.kpis(withPrev, period());
    var plan = C.goalPlan(withPrev, period(), data.goal, todayStr());
    var groups = C.groupByPeriod(withPrev, period());
    if (plan) groups = extendToToday(groups);
    var baseGroups = prev ? C.groupByPeriod(data.entries, period()) : null;
    var mode = ui.chartMode;

    var card = h("div", { class: "card panel" });
    var delta = null;
    if (groups.length > 1) {
      var d = groups[groups.length - 1].profit - groups[groups.length - 2].profit;
      delta = h("span", { class: "delta " + (d >= 0 ? "up" : "down") },
        (d >= 0 ? "▲ " : "▼ ") + money(Math.abs(d)) + " vs previous " + pw());
    }
    var hero = h("div", { class: "hero " + (k.profit >= 0 ? "good" : "bad") },
      h("div", { class: "hero-top" }, h("span", { class: "big-label", text: "Total profit" }), delta),
      h("div", { class: "big-value", text: money(k.profit) }),
      h("div", { class: "mini-stats hide-mobile" },
        mini("Sales", money(k.revenue)), mini("Costs", money(k.costs)), mini("Margin", k.margin === null ? "–" : C.fmtPct(k.margin))));
    card.appendChild(hero);
    card.appendChild(h("div", { class: "controls" },
      periodSeg(true),
      h("div", { class: "seg seg-small", role: "group", "aria-label": "Chart type" },
        h("button", { type: "button", "aria-pressed": String(mode === "period"), text: "Per " + pw(), onclick: function () { ui.chartMode = "period"; renderSide(); } }),
        h("button", { type: "button", "aria-pressed": String(mode === "running"), text: "Running total", onclick: function () { ui.chartMode = "running"; renderSide(); } }))));
    var fig = figure(buildChart(groups, mode, baseGroups, plan));
    if (ui.fresh) { fig.classList.add("anim"); ui.fresh = false; }
    card.appendChild(fig);
    if (plan && groups.length) {
      var keyItems = [];
      if (mode === "running") {
        keyItems.push(h("span", { class: "key-item" }, h("i", { class: "key-line goal" }), "Path to goal"));
        if (!plan.reached && !plan.passed && plan.periodsLeft > 0) keyItems.push(h("span", { class: "key-item" }, h("i", { class: "key-line proj" }), "At your recent pace"));
      } else if (!plan.reached && !plan.passed) {
        keyItems.push(h("span", { class: "key-item" }, h("i", { class: "key-line goal" }), "Profit needed per " + pw()));
      }
      if (keyItems.length) card.appendChild(h("div", { class: "chart-key hide-mobile" }, keyItems));
    }

    if (k.costs > 0) {
      var recovered = Math.min(100, (k.revenue / k.costs) * 100);
      var done = k.profit >= 0;
      var wrap = h("div", { class: "hide-mobile" },
        h("div", { class: "progress-row" }, h("span", { text: "Break-even progress" }), h("span", { text: done ? "Reached" : Math.floor(recovered) + "% of costs recovered" })),
        h("div", { class: "progress" + (done ? " done" : ""), role: "img", "aria-label": Math.floor(recovered) + " percent of costs recovered" }, h("div", { style: "width:" + recovered + "%" })));
      card.appendChild(wrap);
    }
    sideEl.appendChild(card);
    var line = qs("#status-line");
    if (line) line.textContent = statusLine();
  }

  /* ============================================================
     TAB 2: Stock left
     ============================================================ */

  var STOCK_WORDS = { ok: "In stock", low: "Low stock", out: "Out of stock" };
  var SUPPLY_WORDS = { ok: "Stocked", low: "Running low", out: "Used up" };

  function stockItem(id) { return data.stock.filter(function (it) { return it.id === id; })[0]; }

  // Stock that has passed its expiry date is removed automatically. The removed amount is kept on the card as a note.
  function applyExpiry() {
    var today = todayStr(), changed = false;
    data.stock.forEach(function (it) {
      if (it.expires && C.validDate(it.expires) && today >= it.expires) {
        if (it.qty > 0) it.expired = { qty: it.qty, date: it.expires };
        it.qty = 0;
        it.expires = "";
        changed = true;
      }
    });
    if (changed) persist();
    return changed;
  }

  function daysUntil(dateStr) {
    var a = dateStr.split("-").map(Number), t = todayStr().split("-").map(Number);
    return Math.round((Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(t[0], t[1] - 1, t[2])) / 86400000);
  }

  function setStockQty(it, qty) {
    it.qty = Math.max(0, Math.floor(isFinite(qty) ? qty : 0));
    if (it.qty > it.max) it.max = it.qty; // a restock above the old "full" level raises it
    persist();
  }

  function stockCard(it) {
    var st = C.stockStatus(it);
    var sup = it.kind === "supply";
    var pct = it.max > 0 ? Math.min(100, Math.round((it.qty / it.max) * 100)) : 0;
    var pending = ui.pendingStock === it.id;
    function step(label, aria, delta, id) {
      return h("button", { type: "button", class: "step-btn", id: id, "aria-label": aria, text: label,
        onclick: function () { setStockQty(it, it.qty + delta); renderStock(); focusId(id); } });
    }
    var qtyIn = h("input", { type: "number", min: "0", step: "1", inputmode: "numeric", class: "qty-in", "aria-label": "Quantity of " + it.name + " in stock", value: it.qty,
      onchange: function (e) { setStockQty(it, parseFloat(e.target.value)); renderStock(); } });
    var lowIn = h("input", { type: "number", min: "0", step: "1", inputmode: "numeric", class: "low-in", "aria-label": "Low-stock alert level for " + it.name, value: it.low,
      onchange: function (e) { var v = Math.floor(parseFloat(e.target.value)); it.low = isFinite(v) && v > 0 ? v : 0; persist(); renderStock(); } });

    var expNote = null, expEl = null;
    if (biz() && biz().perishable) {
      var d = it.expires ? daysUntil(it.expires) : null;
      if (it.expires && it.qty > 0) {
        expNote = h("div", { class: "exp-note" + (d <= 2 ? " soon" : ""), text: d <= 0 ? "Removed automatically today" : (d === 1 ? "Removed automatically tomorrow" : "Removed automatically on " + niceDate(it.expires)) });
      } else if (it.expired) {
        expNote = h("div", { class: "exp-note gone", text: "Removed " + it.expired.qty + " on " + niceDate(it.expired.date) + " (expired)" });
      }
      // The date box only appears when a date is set (or after "Add expiry date"), so cards without one stay clean.
      if (it.expires || ui.expOpen === it.id) {
        expEl = h("label", { class: "warn-at exp-field" }, "Expires on ",
          h("input", { type: "date", class: "exp-in", id: "exp-in-" + it.id, "aria-label": "Expiry date for " + it.name, value: it.expires || "",
            onchange: function (e) { it.expires = C.validDate(e.target.value) ? e.target.value : ""; if (it.expires) it.expired = null; ui.expOpen = null; persist(); applyExpiry(); renderStock(); } }));
      } else {
        expEl = h("button", { type: "button", class: "link-btn", id: "exp-add-" + it.id, text: "Add expiry date",
          onclick: function () { ui.expOpen = it.id; renderStock(); focusId("exp-in-" + it.id); } });
      }
    }

    var kindBtn = h("button", { type: "button", class: "link-btn", id: "kind-" + it.id, text: sup ? "Move to items for sale" : "Move to supplies",
      onclick: function () { it.kind = sup ? "sale" : "supply"; persist(); renderStock(); } });

    return h("div", { class: "stock-item " + st + (sup ? " supply" : ""), "data-stock": it.id },
      h("div", { class: "stock-top" },
        h("h4", { text: it.name }),
        h("span", { class: "status " + st, text: (sup ? SUPPLY_WORDS : STOCK_WORDS)[st] })),
      h("div", { class: "stock-qty" }, h("span", { class: "stock-num", text: String(it.qty) }), h("span", { class: "stock-left", text: "in stock" })),
      expNote,
      h("div", { class: "level", role: "img", "aria-label": pct + " percent of full stock" }, h("div", { class: "level-fill", style: "width:" + Math.max(st === "out" ? 0 : 4, pct) + "%" })),
      h("div", { class: "stock-controls" },
        step("−", "One fewer " + it.name, -1, "sm-" + it.id), qtyIn, step("+", "One more " + it.name, 1, "sp-" + it.id),
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: "+ 10", "aria-label": "Restock 10 " + it.name, onclick: function () { setStockQty(it, it.qty + 10); renderStock(); } })),
      h("div", { class: "stock-expiry" }, expEl, kindBtn),
      h("div", { class: "stock-foot" },
        h("label", { class: "warn-at" }, "Low-stock alert at ", lowIn),
        it.cost > 0 ? h("span", { class: "muted small", text: "Value " + money(it.qty * it.cost) }) : null,
        h("button", { type: "button", class: "icon-btn" + (pending ? " confirm" : ""), "aria-label": pending ? "Confirm remove " + it.name : "Remove " + it.name,
          text: pending ? "Remove?" : "✕", onclick: function () { askStockDelete(it.id); } })));
  }

  function askStockDelete(id) {
    clearTimeout(stockTimer);
    if (ui.pendingStock === id) {
      ui.pendingStock = null;
      data.stock = data.stock.filter(function (it) { return it.id !== id; });
      persist(); renderStock();
      return;
    }
    ui.pendingStock = id;
    renderStock();
    stockTimer = setTimeout(function () { ui.pendingStock = null; if (ui.tab === "stock") renderStock(); }, 3000);
  }

  function stockForm() {
    var errorEl = h("p", { class: "error", id: "stock-error", role: "alert" });
    var nameIn = h("input", { id: "st-name", type: "text", maxlength: "40", placeholder: "Item name", autocomplete: "off" });
    var qtyIn = h("input", { id: "st-qty", type: "number", min: "0", step: "1", inputmode: "numeric", placeholder: "0" });
    var lowIn = h("input", { id: "st-low", type: "number", min: "0", step: "1", inputmode: "numeric", placeholder: "Auto" });
    var costIn = h("input", { id: "st-cost", type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: "0" });
    var expIn = h("input", { id: "st-expires", type: "date" });
    var perishable = !!(biz() && biz().perishable);
    var kind = "sale";
    var KIND_HINT = { sale: "Something customers buy. At zero it counts as out of stock.", supply: "Packaging, ingredients or tools you use up. These never count as out of stock." };
    var kindHint = h("p", { class: "hint", id: "st-kind-hint", text: KIND_HINT.sale });
    function setKind(k) {
      kind = k;
      qs("#st-kind-sale").setAttribute("aria-pressed", String(k === "sale"));
      qs("#st-kind-supply").setAttribute("aria-pressed", String(k === "supply"));
      kindHint.textContent = KIND_HINT[k];
    }
    var kindSeg = h("div", { class: "seg", role: "group", "aria-label": "Type of item" },
      h("button", { type: "button", id: "st-kind-sale", "aria-pressed": "true", text: "Item for sale", onclick: function () { setKind("sale"); } }),
      h("button", { type: "button", id: "st-kind-supply", "aria-pressed": "false", text: "Supply or overhead", onclick: function () { setKind("supply"); } }));
    return h("form", { class: "card", novalidate: true, onsubmit: function (ev) {
        ev.preventDefault();
        var name = nameIn.value.trim(), qty = Math.floor(parseFloat(qtyIn.value));
        if (!name) { errorEl.textContent = "Enter an item name."; nameIn.focus(); return; }
        if (!isFinite(qty) || qty < 0) { errorEl.textContent = "Enter a quantity of 0 or more."; qtyIn.focus(); return; }
        var low = Math.floor(parseFloat(lowIn.value));
        if (!isFinite(low) || low < 0) low = Math.max(1, Math.round(qty * 0.25));
        var cost = parseFloat(costIn.value);
        var exp = perishable && C.validDate(expIn.value) ? expIn.value : "";
        data.stock.push({ id: S.newId(), name: name.slice(0, 40), kind: kind, qty: qty, low: low, max: Math.max(qty, low, 1), cost: isFinite(cost) && cost > 0 ? cost : 0, expires: exp, expired: null });
        applyExpiry();
        persist(); renderStock(); focusId("st-name");
      } },
      h("div", { class: "card-head" }, h("h3", { text: "Add an item" })),
      h("div", { class: "field" }, kindSeg, kindHint),
      h("div", { class: "field" }, h("label", { for: "st-name", text: "Item name" }), nameIn),
      h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "st-qty", text: "Quantity in stock" }), qtyIn),
        h("div", { class: "field" }, h("label", { for: "st-low" }, "Low-stock alert ", h("span", { class: "opt", text: "(optional)" })), lowIn)),
      h("div", { class: "field" }, h("label", { for: "st-cost" }, "Cost per unit ", h("span", { class: "opt", text: "(optional)" })),
        h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), costIn)),
      perishable
        ? h("div", { class: "field" }, h("label", { for: "st-expires" }, "Expiry date ", h("span", { class: "opt", text: "(optional)" })), expIn,
            h("p", { class: "hint", text: "Stock is removed automatically on this date." }))
        : null,
      errorEl,
      h("button", { type: "submit", class: "btn", text: "Add item" }));
  }

  function statCard(cls, ico, label, value, sub) {
    return h("div", { class: "stat " + cls },
      h("span", { class: "stat-ico", "aria-hidden": "true" }, icon(ico)),
      h("div", null, h("div", { class: "stat-label", text: label }), h("div", { class: "stat-value", text: value }), sub ? h("div", { class: "stat-sub", text: sub }) : null));
  }

  function renderStock() {
    var root = clear(qs("#tab-stock"));
    var sum = C.stockSummary(data.stock);
    root.appendChild(hello("Stock", "Track how many of each item you have left to sell."));

    if (data.stock.length) {
      root.appendChild(h("div", { class: "stat-row", id: "stock-stats" },
        statCard("s-green", "box", "Items for sale", String(sum.items), sum.items ? sum.units + " units" + (sum.value > 0 ? " · " + money(sum.value) + " at cost" : "") : "None tracked"),
        statCard("s-yellow", "clock", "Low stock", String(sum.low), sum.low ? "At or below alert level" : "None"),
        statCard("s-coral", "out", "Out of stock", String(sum.out), sum.out ? "Unavailable to customers" : "None"),
        statCard("s-blue", "wallet", "Supplies to reorder", String(sum.suppliesLow), sum.supplies ? (sum.suppliesLow ? "Low or used up" : "All stocked") : "None tracked")));
    }

    var list;
    if (!data.stock.length) {
      list = h("div", { class: "card" }, emptyState("box", "No items yet", "Add the items you sell, and the supplies you use up, to see what is running low.",
        h("button", { type: "button", class: "btn btn-secondary", id: "stock-example", text: "Load example items", onclick: function () { data.stock = S.exampleStock(); persist(); renderStock(); } })));
    } else {
      var order = { out: 0, low: 1, ok: 2 };
      var byStatus = function (a, b) { return order[C.stockStatus(a)] - order[C.stockStatus(b)]; };
      var saleItems = data.stock.filter(function (it) { return it.kind !== "supply"; }).sort(byStatus);
      var supplyItems = data.stock.filter(function (it) { return it.kind === "supply"; }).sort(byStatus);
      list = h("div", { id: "stock-list" });
      if (saleItems.length) {
        list.appendChild(h("h3", { class: "group-title", text: "Items for sale" }));
        list.appendChild(h("div", { class: "stock-grid", id: "stock-sale" }, saleItems.map(stockCard)));
      }
      if (supplyItems.length) {
        list.appendChild(h("h3", { class: "group-title", text: "Supplies and overheads" }));
        list.appendChild(h("p", { class: "group-sub", text: "Things you use up, like packaging. These are not counted as out of stock." }));
        list.appendChild(h("div", { class: "stock-grid", id: "stock-supplies" }, supplyItems.map(stockCard)));
      }
    }
    root.appendChild(h("div", { class: "layout stock-layout" + (data.stock.length ? "" : " no-items") }, h("div", { class: "col" }, stockForm()), h("div", { class: "col list-col" }, list)));
  }


  /* ============================================================
     TAB: Menu / Classes / Services  (what the business offers)
     Products get a simple price list. Tutoring gets classes with seats and a schedule.
     Services gets one combined section: price list plus schedule (one time, weekly...).
     ============================================================ */

  var WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var REPEATS = [["once", "One time"], ["weekly", "Every week"], ["biweekly", "Every 2 weeks"], ["monthly", "Every month"]];

  function menuInfo() {
    var kind = (biz() && biz().menuKind) || "products";
    if (kind === "classes") return { kind: kind, scheduled: true, tab: "Classes", title: "Classes", sub: "Set up your classes with a price, a number of seats, dates and times.",
      add: "Add a class", save: "Save class", nameLabel: "Class name", priceLabel: "Price per student", costLabel: "Cost per session", capLabel: "Seats (students at once)", enrLabel: "Students enrolled", seatWord: "student", seatsWord: "students", emptyTitle: "No classes yet", emptyText: "Add a class to track its seats, schedule and income." };
    if (kind === "services") return { kind: kind, scheduled: true, tab: "Services", title: "Services", sub: "List what you offer, then choose whether it is a one-time job or repeats.",
      add: "Add a service", save: "Save service", nameLabel: "Service name", priceLabel: "Price per booking", costLabel: "Cost per booking", capLabel: "Clients at a time", enrLabel: "Clients booked", seatWord: "client", seatsWord: "clients", emptyTitle: "No services yet", emptyText: "Add a service to set its price and schedule." };
    return { kind: "products", scheduled: false, tab: "Menu", title: "Menu", sub: "List what you sell, its price and what it costs you to make.",
      add: "Add an item", save: "Save item", nameLabel: "Item name", priceLabel: "Price", costLabel: "Cost to make", emptyTitle: "No items yet", emptyText: "Add what you sell. The margin on each item is worked out for you." };
  }

  function scheduleText(it) {
    var time = it.start ? it.start + (it.end ? "–" + it.end : "") : "";
    var parts = [];
    if (it.repeat === "once") {
      if (it.date) { var t = dateParts(it.date); parts.push(WEEKDAYS[new Date(Date.UTC(t.y, t.m, t.d)).getUTCDay()] + " " + niceDate(it.date)); }
      else parts.push("Date not set");
    } else if (it.repeat === "monthly") {
      parts.push(it.date ? "Monthly on day " + dateParts(it.date).d : "Every month");
    } else {
      var names = it.days.map(function (d) { return WEEKDAYS[d]; }).join(", ");
      parts.push((it.repeat === "biweekly" ? "Every 2 weeks on " : "Every ") + (names || "day not set"));
    }
    if (time) parts.push(time);
    if (it.repeat !== "once" && it.date) parts.push("from " + niceDate(it.date));
    return parts.join(" · ");
  }

  function menuForm(info, editing) {
    var it = editing || { name: "", price: "", cost: "", note: "", capacity: 1, enrolled: 0, repeat: "once", days: [], date: "", start: "", end: "" };
    var days = it.days.slice(), repeat = it.repeat;
    var errorEl = h("p", { class: "error", id: "menu-error", role: "alert" });
    var nameIn = h("input", { id: "m-name", type: "text", maxlength: "40", placeholder: "e.g. " + (biz().menuHint || "Item name"), autocomplete: "off", value: it.name });
    var priceIn = h("input", { id: "m-price", type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: "0", value: it.price || "" });
    var costIn = h("input", { id: "m-cost", type: "number", min: "0", step: "any", inputmode: "decimal", placeholder: "0", value: it.cost || "" });
    var noteIn = h("input", { id: "m-note", type: "text", maxlength: "80", placeholder: "e.g. Contains nuts", value: it.note });
    var capIn = h("input", { id: "m-cap", type: "number", min: "1", step: "1", inputmode: "numeric", value: it.capacity });
    var enrIn = h("input", { id: "m-enr", type: "number", min: "0", step: "1", inputmode: "numeric", value: it.enrolled });
    var dateIn = h("input", { id: "m-date", type: "date", value: it.date });
    var startIn = h("input", { id: "m-start", type: "time", value: it.start });
    var endIn = h("input", { id: "m-end", type: "time", value: it.end });
    var repSel = h("select", { id: "m-repeat", value: repeat, onchange: function (e) { repeat = e.target.value; sync(); } },
      REPEATS.map(function (r) { return h("option", { value: r[0], text: r[1] }); }));
    var dayRow = h("div", { class: "day-row", role: "group", "aria-label": "Days of the week" }, WEEKDAYS.map(function (d, i) {
      return h("button", { type: "button", class: "day-btn", id: "m-day-" + i, text: d, "aria-label": WEEKDAYS_LONG[i], "aria-pressed": String(days.indexOf(i) >= 0),
        onclick: function (e) {
          var at = days.indexOf(i);
          if (at >= 0) days.splice(at, 1); else days.push(i);
          e.currentTarget.setAttribute("aria-pressed", String(days.indexOf(i) >= 0));
        } });
    }));
    var daysField = h("div", { class: "field" }, h("span", { class: "label", text: "Days" }), dayRow);
    var dateLabel = h("label", { for: "m-date", text: "Date" });
    function sync() {
      daysField.hidden = !(repeat === "weekly" || repeat === "biweekly");
      dateLabel.textContent = repeat === "once" ? "Date" : repeat === "monthly" ? "Starting date (day of the month)" : "Starting from (optional)";
    }

    var form = h("form", { class: "card", novalidate: true, onsubmit: function (ev) {
        ev.preventDefault();
        var name = nameIn.value.trim(), price = parseFloat(priceIn.value), cost = parseFloat(costIn.value);
        if (!name) { errorEl.textContent = "Enter a name."; nameIn.focus(); return; }
        if (!isFinite(price) || price <= 0) { errorEl.textContent = "Enter a price greater than 0."; priceIn.focus(); return; }
        var rec = { id: it.id || S.newId(), name: name.slice(0, 40), price: price, cost: isFinite(cost) && cost > 0 ? cost : 0,
          note: noteIn.value.trim().slice(0, 80), capacity: 1, enrolled: 0, repeat: "once", days: [], date: "", start: "", end: "" };
        if (info.scheduled) {
          var cap = Math.floor(parseFloat(capIn.value)), enr = Math.floor(parseFloat(enrIn.value));
          if (!isFinite(cap) || cap < 1) { errorEl.textContent = "Enter at least 1 for " + info.capLabel.toLowerCase() + "."; capIn.focus(); return; }
          if (!isFinite(enr) || enr < 0) enr = 0;
          if (enr > cap) { errorEl.textContent = info.enrLabel + " cannot be more than " + info.capLabel.toLowerCase() + "."; enrIn.focus(); return; }
          if (repeat === "once" && !C.validDate(dateIn.value)) { errorEl.textContent = "Choose a date."; dateIn.focus(); return; }
          if ((repeat === "weekly" || repeat === "biweekly") && !days.length) { errorEl.textContent = "Choose at least one day."; return; }
          if (repeat === "monthly" && !C.validDate(dateIn.value)) { errorEl.textContent = "Choose a starting date."; dateIn.focus(); return; }
          if (startIn.value && endIn.value && endIn.value <= startIn.value) { errorEl.textContent = "The end time must be after the start time."; endIn.focus(); return; }
          rec.capacity = cap; rec.enrolled = enr; rec.repeat = repeat;
          rec.days = (repeat === "weekly" || repeat === "biweekly") ? days.slice().sort() : [];
          rec.date = C.validDate(dateIn.value) ? dateIn.value : "";
          rec.start = startIn.value; rec.end = endIn.value;
        }
        if (editing) data.menu = data.menu.map(function (m) { return m.id === rec.id ? rec : m; }); else data.menu.push(rec);
        ui.menuEdit = null;
        persist(); renderMenu(); focusId("m-name");
      } },
      h("div", { class: "card-head" }, h("h3", { text: editing ? "Edit " + it.name : info.add })),
      h("div", { class: "field" }, h("label", { for: "m-name", text: info.nameLabel }), nameIn),
      h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "m-price", text: info.priceLabel }), h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), priceIn)),
        h("div", { class: "field" }, h("label", { for: "m-cost" }, info.costLabel + " ", h("span", { class: "opt", text: "(optional)" })), h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), costIn))));
    if (info.scheduled) {
      form.appendChild(h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "m-cap", text: info.capLabel }), capIn),
        h("div", { class: "field" }, h("label", { for: "m-enr", text: info.enrLabel }), enrIn)));
      form.appendChild(h("div", { class: "field" }, h("label", { for: "m-repeat", text: "How often" }), repSel));
      form.appendChild(daysField);
      form.appendChild(h("div", { class: "field" }, dateLabel, dateIn));
      form.appendChild(h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "m-start" }, "Start time ", h("span", { class: "opt", text: "(optional)" })), startIn),
        h("div", { class: "field" }, h("label", { for: "m-end" }, "End time ", h("span", { class: "opt", text: "(optional)" })), endIn)));
      sync();
    } else {
      form.appendChild(h("div", { class: "field" }, h("label", { for: "m-note" }, "Note ", h("span", { class: "opt", text: "(optional)" })), noteIn));
    }
    form.appendChild(errorEl);
    form.appendChild(h("div", { class: "btn-row", style: "margin-top:0" },
      h("button", { type: "submit", class: "btn", id: "menu-save", text: editing ? "Save changes" : info.add }),
      editing ? h("button", { type: "button", class: "btn btn-secondary", id: "menu-cancel", text: "Cancel", onclick: function () { ui.menuEdit = null; renderMenu(); } }) : null));
    return form;
  }

  var TAG_CLASS = { "Best seller": "seller", "Top earner": "earner", "Best margin": "margin", "Seller's choice": "pick" };
  function tagRow(labels) {
    if (!labels || !labels.length) return null;
    return h("div", { class: "tag-row" }, labels.map(function (l) { return h("span", { class: "tag tag-" + TAG_CLASS[l], text: l }); }));
  }

  // Products are shown as a menu: name, a dotted line, then the price on the right. Labels come from recorded sales.
  function menuSheet(info, ins) {
    var card = h("div", { class: "card menu-sheet", id: "menu-list" });
    card.appendChild(h("div", { class: "sheet-head" },
      h("h3", { text: (data.settings.businessName || "").trim() || "Menu" }),
      h("span", { class: "count-badge", text: data.menu.length + (data.menu.length === 1 ? " item" : " items") })));
    card.appendChild(h("ul", { class: "sheet-list" }, data.menu.map(function (it) {
      var i = ins[it.id], pending = ui.pendingMenu === it.id;
      var margin = it.price > 0 && it.cost > 0 ? Math.round(((it.price - it.cost) / it.price) * 100) : null;
      var facts = [];
      if (it.note) facts.push(it.note);
      if (i.units > 0) facts.push("Sold " + i.units);
      if (margin !== null) facts.push("Costs " + money(it.cost) + " · " + margin + "% margin");
      return h("li", { class: "sheet-row", "data-menu": it.id },
        h("div", { class: "sheet-line" },
          h("span", { class: "sheet-name", text: it.name }),
          h("span", { class: "sheet-dots", "aria-hidden": "true" }),
          h("span", { class: "sheet-price", text: money(it.price) })),
        (i.labels.length || facts.length) ? h("div", { class: "sheet-meta" }, tagRow(i.labels), facts.length ? h("span", { class: "sheet-facts", text: facts.join("  ·  ") }) : null) : null,
        h("div", { class: "sheet-actions" },
          h("button", { type: "button", class: "link-btn", "aria-pressed": String(!!it.pick), text: it.pick ? "Remove seller's choice" : "Mark as seller's choice",
            onclick: function () { it.pick = !it.pick; persist(); renderMenu(); } }),
          h("button", { type: "button", class: "link-btn", text: "Use in promos", onclick: function () {
            var st = promoState(); st.basics.price = String(it.price); if (it.cost > 0) st.basics.cost = String(it.cost);
            persist(); showTab("promo", true);
          } }),
          h("button", { type: "button", class: "link-btn", text: "Edit", "aria-label": "Edit " + it.name, onclick: function () { ui.menuEdit = it.id; renderMenu(); window.scrollTo(0, 0); } }),
          h("button", { type: "button", class: "link-btn danger" + (pending ? " confirm" : ""), "aria-label": pending ? "Confirm remove " + it.name : "Remove " + it.name,
            text: pending ? "Remove?" : "Remove", onclick: function () { askMenuDelete(it.id); } })));
    })));
    return card;
  }

  function menuCard(info, it, labels) {
    var pending = ui.pendingMenu === it.id;
    var margin = !info.scheduled && it.price > 0 && it.cost > 0 ? Math.round(((it.price - it.cost) / it.price) * 100) : null;
    var top = h("div", { class: "stock-top" }, h("h4", { text: it.name }),
      margin !== null ? h("span", { class: "status " + (margin < 0 ? "out" : margin < 20 ? "low" : ""), text: "Margin " + margin + "%" }) : null);
    var body = [top];
    if (labels && labels.length) body.push(tagRow(labels));
    body.push(h("div", { class: "menu-price" }, h("strong", { text: money(it.price) }), info.scheduled ? h("span", { text: " per " + (info.kind === "classes" ? "student" : "booking") }) : null,
      it.cost > 0 ? h("span", { class: "muted small", text: "  ·  costs " + money(it.cost) + (info.scheduled ? " per session" : "") }) : null));
    if (info.scheduled) {
      body.push(h("div", { class: "menu-when", text: scheduleText(it) }));
      var pct = Math.round((it.enrolled / it.capacity) * 100);
      var full = it.enrolled >= it.capacity;
      function setEnr(v) { it.enrolled = Math.max(0, Math.min(it.capacity, v)); persist(); renderMenu(); }
      body.push(h("div", { class: "menu-seats" },
        h("span", { class: "menu-seat-count", text: it.enrolled + " of " + it.capacity + " " + (it.capacity === 1 ? info.seatWord : info.seatsWord) }),
        h("span", { class: "status " + (full ? "out" : ""), text: full ? "Full" : (it.capacity - it.enrolled) + " left" })));
      body.push(h("div", { class: "level", role: "img", "aria-label": pct + " percent full" }, h("div", { class: "level-fill", style: "width:" + Math.max(it.enrolled ? 4 : 0, pct) + "%" })));
      body.push(h("div", { class: "stock-controls" },
        h("button", { type: "button", class: "step-btn", id: "me-m-" + it.id, "aria-label": "One fewer " + info.seatWord + " in " + it.name, text: "−", onclick: function () { setEnr(it.enrolled - 1); focusId("me-m-" + it.id); } }),
        h("span", { class: "menu-enr", text: String(it.enrolled) }),
        h("button", { type: "button", class: "step-btn", id: "me-p-" + it.id, "aria-label": "One more " + info.seatWord + " in " + it.name, text: "+", onclick: function () { setEnr(it.enrolled + 1); focusId("me-p-" + it.id); } })));
      var income = it.enrolled * it.price - it.cost;
      body.push(h("div", { class: "menu-money" },
        h("span", null, "Per session now ", h("strong", { class: income >= 0 ? "pos-text" : "neg-text", text: money(income) })),
        h("span", null, "When full ", h("strong", { text: money(it.capacity * it.price - it.cost) }))));
    } else if (it.note) {
      body.push(h("div", { class: "menu-when", text: it.note }));
    }
    body.push(h("div", { class: "stock-foot" },
      !info.scheduled ? h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Use in promos", onclick: function () {
        var st = promoState(); st.basics.price = String(it.price); if (it.cost > 0) st.basics.cost = String(it.cost);
        persist(); showTab("promo", true);
      } }) : null,
      h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Edit", "aria-label": "Edit " + it.name, onclick: function () { ui.menuEdit = it.id; renderMenu(); window.scrollTo(0, 0); } }),
      h("button", { type: "button", class: "icon-btn" + (pending ? " confirm" : ""), "aria-label": pending ? "Confirm remove " + it.name : "Remove " + it.name,
        text: pending ? "Remove?" : "✕", onclick: function () { askMenuDelete(it.id); } })));
    return h("div", { class: "stock-item menu-item", "data-menu": it.id }, body);
  }

  var menuTimer = null;
  function askMenuDelete(id) {
    clearTimeout(menuTimer);
    if (ui.pendingMenu === id) {
      ui.pendingMenu = null;
      data.menu = data.menu.filter(function (m) { return m.id !== id; });
      if (ui.menuEdit === id) ui.menuEdit = null;
      persist(); renderMenu();
      return;
    }
    ui.pendingMenu = id;
    renderMenu();
    menuTimer = setTimeout(function () { ui.pendingMenu = null; if (ui.tab === "menu") renderMenu(); }, 3000);
  }

  function renderMenu() {
    var info = menuInfo();
    var root = clear(qs("#tab-menu"));
    root.appendChild(hello(info.title, info.sub));
    var editing = ui.menuEdit ? data.menu.filter(function (m) { return m.id === ui.menuEdit; })[0] : null;
    if (!editing) ui.menuEdit = null;

    if (data.menu.length) {
      var cards;
      if (info.scheduled) {
        var seats = 0, filled = 0, now = 0;
        data.menu.forEach(function (m) { seats += m.capacity; filled += m.enrolled; now += m.enrolled * m.price - m.cost; });
        cards = [
          statCard("s-green", "box", info.title, String(data.menu.length), data.menu.filter(function (m) { return m.repeat !== "once"; }).length + " repeating"),
          statCard("s-yellow", "clock", info.kind === "classes" ? "Seats filled" : "Booked", filled + " of " + seats, seats - filled + " left"),
          statCard("s-blue", "wallet", "Per session now", money(now), "After session costs")];
      } else {
        var withCost = data.menu.filter(function (m) { return m.cost > 0; });
        var avg = withCost.length ? Math.round(withCost.reduce(function (a, m) { return a + (m.price - m.cost) / m.price; }, 0) / withCost.length * 100) : null;
        cards = [
          statCard("s-green", "box", "Items", String(data.menu.length), data.menu.length === 1 ? "On your menu" : "On your menu"),
          statCard("s-blue", "wallet", "Average margin", avg === null ? "–" : avg + "%", avg === null ? "Add costs to see this" : "Across items with a cost")];
      }
      root.appendChild(h("div", { class: "stat-row", id: "menu-stats" }, cards));
    }

    var list;
    if (!data.menu.length) list = h("div", { class: "card" }, emptyState("box", info.emptyTitle, info.emptyText));
    else {
      var ins = C.menuInsights(data.menu, data.entries, { margin: info.kind !== "classes" });
      list = info.kind === "products" ? menuSheet(info, ins)
        : h("div", { class: "stock-grid", id: "menu-list" }, data.menu.map(function (m) { return menuCard(info, m, ins[m.id].labels); }));
    }
    root.appendChild(h("div", { class: "layout stock-layout" + (data.menu.length ? "" : " no-items") }, h("div", { class: "col" }, menuForm(info, editing)), h("div", { class: "col list-col" }, list)));
  }

  /* ============================================================
     TAB 3: Promo planner  (inputs left, live graph right)
     ============================================================ */

  function typeLabel(type) {
    var b = biz();
    return (b && b.typeLabels && b.typeLabels[type]) || (C.PROMO_TYPES.filter(function (t) { return t.id === type; })[0] || {}).label || type;
  }

  function fieldsFor(type) {
    var c = cur(), b = biz();
    var setup = { key: "fixed", label: "Set-up costs", optional: true, unit: c, side: "pre", def: "", ph: "0" };
    switch (type) {
      case "percent":
        return [{ key: "discount", label: "Discount", unit: "%", side: "post", def: "20", ph: "20" }, setup];
      case "dollar":
        return [{ key: "discount", label: "Amount off each " + b.item, unit: c, side: "pre", def: "0.50", ph: "0.50" }, setup];
      case "bogo":
        return [
          { key: "buy", label: "Customer buys", unit: b.items, side: "post", def: "1", ph: "1" },
          { key: "free", label: "and gets free", unit: b.items, side: "post", def: "1", ph: "1" },
          setup];
      case "bundle":
        return [
          { key: "bundlePrice", label: "Bundle price", unit: c, side: "pre", def: "", ph: "0" },
          { key: "a1price", label: "Extra item 1: normal price", unit: c, side: "pre", def: "", ph: "0" },
          { key: "a1cost", label: "Extra item 1: your cost", unit: c, side: "pre", def: "", ph: "0" },
          { key: "a2price", label: "Extra item 2: normal price", optional: true, unit: c, side: "pre", def: "", ph: "" },
          { key: "a2cost", label: "Extra item 2: your cost", optional: true, unit: c, side: "pre", def: "", ph: "" },
          setup];
      case "sample":
        return [
          { key: "samples", label: "Number of " + b.samples + " given out", def: "20", ph: "20" },
          { key: "sampleCost", label: "Cost per sample", optional: true, unit: c, side: "pre", def: "", ph: "Same as item cost" },
          { key: "conversion", label: "Share who become customers", unit: "%", side: "post", def: "10", ph: "10" },
          { key: "repeat", label: "Purchases per new customer", unit: "times", side: "post", def: "2", ph: "2" },
          setup];
      case "stamp":
        return [
          { key: "stamps", label: "Purchases needed for a reward", unit: "purchases", side: "post", def: "5", ph: "5" },
          { key: "share", label: "Share of customers who join", unit: "%", side: "post", def: "50", ph: "50" },
          setup];
      case "subscription":
        return [
          { key: "planPrice", label: "Plan price", unit: c, side: "pre", def: "", ph: "0" },
          { key: "items", label: "Number of " + b.items + " in the plan", unit: b.items, side: "post", def: "12", ph: "12" },
          { key: "switchers", label: "Current customers expected to switch", optional: true, def: "0", ph: "0" },
          { key: "normalBuys", label: "What a switcher would normally buy", optional: true, unit: b.items, side: "post", def: "", ph: "Same as plan" },
          setup];
      case "custom":
        return [
          { key: "price", label: "Price customers pay during the promotion", unit: c, side: "pre", def: "", ph: "0" },
          { key: "extraCost", label: "Extra cost per " + b.item + " (gift, packaging)", optional: true, unit: c, side: "pre", def: "", ph: "0" },
          { key: "share", label: "Share of sales that use it", unit: "%", side: "post", def: "100", ph: "100" },
          setup];
      default:
        return [];
    }
  }

  // What one "extra sale" means for each promotion type.
  function needUnit(r) {
    if (r.type === "sample") return "new customers needed";
    if (r.type === "subscription") return "new subscribers needed";
    return "extra " + biz().items + " per " + pw();
  }

  function defaultParams(type) {
    var p = {};
    fieldsFor(type).forEach(function (f) { p[f.key] = f.def; });
    return p;
  }
  function newSlot(type) { return { type: type, name: typeLabel(type), params: defaultParams(type) }; }
  function slotFromIdea(idea) {
    return { type: idea.type, name: idea.name, params: Object.assign(defaultParams(idea.type), idea.params || {}) };
  }

  function promoState() {
    if (!data.promo) {
      var b = biz();
      var sug = C.suggestFromTracker(data.entries, period());
      data.promo = {
        basics: {
          price: sug.price !== null ? fill(sug.price) : b.price,
          cost: sug.unitCost !== null ? fill(sug.unitCost) : b.cost,
          baseline: sug.baseline !== null ? fill(sug.baseline) : b.baseline
        },
        slots: [slotFromIdea(b.ideas[0])]
      };
      persist();
    }
    return data.promo;
  }

  function toCalcParams(slot) {
    var p = slot.params || {};
    if (slot.type === "bundle") {
      return { bundlePrice: p.bundlePrice, fixed: p.fixed, addons: [{ price: p.a1price, cost: p.a1cost }, { price: p.a2price, cost: p.a2cost }] };
    }
    return p;
  }

  /* ---------- Recommendations: which promos suit this business at this stage ---------- */

  function stageId() {
    var s = data.settings.stage;
    return B.STAGES.some(function (x) { return x.id === s; }) ? s : "launch";
  }

  function addIdea(idea) {
    var state = data.promo;
    var at;
    if (state.slots.length < 3) { state.slots.push(slotFromIdea(idea)); at = state.slots.length - 1; } else { state.slots[2] = slotFromIdea(idea); at = 2; }
    persist();
    renderPromo();
    focusId("p" + at + "-name"); // the new card opens ready to rename or adjust
  }

  // Ranked by fit for the business and stage (set in businesses.js). Promos that would lose money at the student's own numbers are left out.
  function fillRec(box, state, basics) {
    clear(box);
    var b = biz(), st = stageId();
    var picks = (b.recommend[st] || []).map(function (idx) {
      var idea = b.ideas[idx];
      return { idx: idx, idea: idea, r: C.calcPromo(idea.type, basics, toCalcParams(slotFromIdea(idea))) };
    }).filter(function (p) { return p.r.error || p.r.feasible; }).slice(0, 3);

    box.appendChild(h("div", { class: "card-head" }, h("h3", { text: "Business stage" })));
    box.appendChild(h("div", { class: "stages", role: "group", "aria-label": "Business stage" }, B.STAGES.map(function (s) {
      return h("button", { type: "button", id: "stage-" + s.id, class: "stage", "aria-pressed": String(s.id === st),
        onclick: function () { data.settings.stage = s.id; persist(); updatePromoResults(); focusId("stage-" + s.id); } },
        h("span", { text: B.stageLabel(b, s.id) }));
    })));

    var head = h("div", { class: "card-head", style: "margin-top:16px" }, h("h3", { text: "Recommended for " + b.label.toLowerCase() }));
    if (picks.length > 1) {
      head.appendChild(h("button", { type: "button", class: "btn btn-small", id: "compare-top", text: "Compare top " + picks.length, onclick: function () {
        state.slots = picks.map(function (p) { return slotFromIdea(p.idea); });
        persist(); renderPromo();
      } }));
    }
    box.appendChild(head);

    box.appendChild(h("div", { class: "recs" }, picks.map(function (p, i) {
      var r = p.r, num = "";
      if (!r.error) {
        if (r.type === "sample") num = r.extraSales + " new " + C.plural(r.extraSales, "customer") + " needed";
        else if (r.type === "subscription") num = r.extraSales + " new " + C.plural(r.extraSales, "subscriber") + " needed";
        else num = r.extraSales === 0 ? "No extra sales needed" : r.extraSales + " extra " + biz().items + " per " + pw();
      }
      return h("div", { class: "rec-row" + (i === 0 ? " top" : "") },
        h("div", { class: "rec-main" },
          h("div", { class: "rec-name" }, p.idea.name, i === 0 ? h("span", { class: "badge badge-best", text: "Best fit" }) : null),
          h("div", { class: "rec-why", text: B.why(b, st, p.idea.type) })),
        h("div", { class: "rec-num" }, num, !r.error ? h("span", { class: "badge badge-" + r.risk.level, text: r.risk.label }) : null),
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Add and edit", "aria-label": "Add " + p.idea.name + " and edit it", onclick: function () { addIdea(p.idea); } }));
    })));

    var shown = picks.map(function (p) { return p.idx; });
    var more = b.ideas.filter(function (idea, idx) { return shown.indexOf(idx) < 0; });
    box.appendChild(h("div", { class: "rec-more-label", text: "Other options" }));
    box.appendChild(h("div", { class: "chips" },
      more.map(function (idea) {
        return h("button", { type: "button", class: "idea", text: "+ " + idea.name, onclick: function () { addIdea(idea); } });
      })));
  }

  function renderPromo() {
    var root = clear(qs("#tab-promo"));
    var state = promoState();
    var b = biz();
    var left = h("div", { class: "col" });
    promoSide = h("aside", { class: "side", "aria-label": "Promotion chart" });
    root.appendChild(hello("Promotions", "Compare promotions and see how many extra sales each one needs to cover its cost. Add any recommendation, then rename it or change its numbers."));
    root.appendChild(h("div", { class: "layout" }, left, promoSide));

    recBox = h("div", { class: "card" });
    left.appendChild(recBox);

    left.appendChild(basicsCard(state));
    state.slots.forEach(function (slot, i) { left.appendChild(slotCard(state, slot, i)); });
    if (state.slots.length < 3) {
      left.appendChild(h("div", { class: "btn-row", style: "margin:0 0 16px" },
        h("button", { type: "button", class: "btn btn-secondary", text: "Add another promotion", onclick: function () {
          var used = state.slots.map(function (s) { return s.type; });
          var pick = ["percent", "bogo", "bundle", "sample", "stamp", "dollar", "subscription"].filter(function (t) { return used.indexOf(t) < 0; })[0] || "percent";
          state.slots.push(newSlot(pick));
          persist(); renderPromo();
          focusId("slot-type-" + (state.slots.length - 1));
        } })));
    }
    updatePromoResults();
  }

  function basicsCard(state) {
    var b = biz(), bs = state.basics;
    var sug = C.suggestFromTracker(data.entries, period());
    var haveSug = sug.price !== null;

    function numField(key, label, prefix) {
      var id = "b-" + key;
      var input = h("input", { id: id, type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: "0", value: bs[key],
        oninput: function (e) { bs[key] = e.target.value; persist(); updatePromoResults(); } });
      return h("div", { class: "field" }, h("label", { for: id, text: label }),
        prefix ? h("div", { class: "input-group" }, h("span", { class: "affix pre", text: prefix }), input) : input);
    }

    return h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h3", { text: "Your numbers" }),
        haveSug ? h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Use my recorded figures", onclick: function () {
          if (sug.price !== null) bs.price = String(sug.price);
          if (sug.unitCost !== null) bs.cost = String(sug.unitCost);
          if (sug.baseline !== null) bs.baseline = String(sug.baseline);
          persist(); renderPromo();
        } }) : null),
      h("div", { class: "grid-3" },
        numField("price", "Price per " + b.item, cur()),
        numField("cost", "Cost per " + b.item, cur()),
        numField("baseline", b.items.charAt(0).toUpperCase() + b.items.slice(1) + " sold per " + pw(), "")));
  }

  function slotCard(state, slot, index) {

    var typeSel = h("select", { id: "slot-type-" + index, "aria-label": "Promotion type", value: slot.type,
      onchange: function (e) { slot.type = e.target.value; slot.name = typeLabel(slot.type); slot.params = defaultParams(slot.type); persist(); renderPromo(); focusId("slot-type-" + index); } },
      C.PROMO_TYPES.filter(function (t) { return t.id !== "custom" || slot.type === "custom"; }).map(function (t) { return h("option", { value: t.id, text: typeLabel(t.id) }); }));

    return h("div", { class: "card promo-card c" + index },
      h("div", { class: "card-head" },
        h("h3", { id: "slot-title-" + index, text: "Promotion " + "ABC".charAt(index) + ": " + slot.name }),
        state.slots.length > 1
          ? h("button", { type: "button", class: "btn btn-danger btn-small", text: "Remove", "aria-label": "Remove promotion " + "ABC".charAt(index),
              onclick: function () { state.slots.splice(index, 1); persist(); renderPromo(); } })
          : null),
      h("div", { class: "field" }, typeSel),
      h("div", { class: "field" }, h("label", { for: "p" + index + "-name", text: "Promotion name" }),
        h("input", { id: "p" + index + "-name", type: "text", maxlength: "40", placeholder: typeLabel(slot.type), value: slot.name,
          oninput: function (e) { slot.name = e.target.value.trim() || typeLabel(slot.type); persist(); updatePromoResults(); } })),
      h("div", { class: "promo-fields" }, fieldsFor(slot.type).map(function (f) { return promoField(slot, f, index); })));
  }

  function promoField(slot, f, index) {
    var id = "p" + index + "-" + f.key;
    var input = h("input", { id: id, type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: f.ph || "", value: slot.params[f.key],
      oninput: function (e) { slot.params[f.key] = e.target.value; persist(); updatePromoResults(); } });
    return h("div", { class: "field" },
      h("label", { for: id }, f.label, f.optional ? h("span", { class: "opt", text: " (optional)" }) : null),
      h("div", { class: "input-group" },
        f.side === "pre" ? h("span", { class: "affix pre", text: f.unit }) : null,
        input,
        f.side === "post" ? h("span", { class: "affix post", text: f.unit }) : null));
  }

  // Runs every time any promo number changes: recalculates, then redraws the graph and the list beside it.
  function updatePromoResults() {
    var state = data.promo;
    if (!state || ui.tab !== "promo" || !promoSide) return;
    var basics = { price: state.basics.price, cost: state.basics.cost, baseline: state.basics.baseline, period: period(), currency: cur() };
    var results = state.slots.map(function (slot) { return C.calcPromo(slot.type, basics, toCalcParams(slot)); });
    var cmp = C.compare(results);

    if (recBox) fillRec(recBox, state, basics);
    state.slots.forEach(function (slot, i) {
      var t = qs("#slot-title-" + i);
      if (t) t.textContent = "Promotion " + "ABC".charAt(i) + ": " + slot.name;
    });
    clear(promoSide);
    var legend = h("div", { class: "legend" }, results.map(function (r, i) {
      var slot = state.slots[i];
      var right;
      if (r.error) right = h("div", { class: "legend-num" }, h("small", { text: "Enter your numbers" }));
      else if (!r.feasible) right = h("div", { class: "legend-num" }, h("span", { class: "badge badge-loss", text: "Loses money" }));
      else {
        var unit = needUnit(r);
        right = h("div", { class: "legend-num" },
          r.extraSales === 0 ? "None needed" : String(r.extraSales),
          h("small", { text: (r.extraSales === 0 ? "" : unit + " · ") + (r.growthPct === null ? "" : "+" + C.fmtPct(r.growthPct)) }),
          h("span", { class: "badge badge-" + r.risk.level, text: r.risk.label }),
          i === cmp.bestIndex && results.length > 1 ? h("span", { class: "badge badge-best", text: "Lowest risk" }) : null);
      }
      return h("div", { class: "legend-row" + (i === cmp.bestIndex && results.length > 1 ? " best" : "") },
        h("span", { class: "swatch c" + i }),
        h("div", null, h("div", { class: "legend-name", text: slot.name }), h("div", { class: "legend-sub", text: r.error ? typeLabel(slot.type) : r.label })),
        right);
    }));

    promoSide.appendChild(h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h3", { text: "Break-even by promotion" })),
      figure(buildPromoChart(results, C.num(state.basics.baseline))),
      legend,
      makeExplain("explain")));
    var mob = qs("#explain-mobile");
    if (mob) mob.parentNode.removeChild(mob);
    var col = qs("#tab-promo .col");
    if (col) { var m = makeExplain("explain explain-mobile card"); m.id = "explain-mobile"; col.appendChild(m); }
  }

  /* ============================================================
     TAB 4: Glossary
     ============================================================ */

  function renderLearn() {
    var root = clear(qs("#tab-learn"));
    var dl = h("dl", { class: "gloss" });
    var search = h("input", { id: "gloss-search", type: "search", placeholder: "Search terms", "aria-label": "Search the glossary", value: ui.glossFilter,
      oninput: function (e) { ui.glossFilter = e.target.value; fillGlossary(dl); } });
    root.appendChild(h("div", { class: "narrow" },
      hello("Glossary", "Definitions of the terms used in ProfitPal."),
      h("div", { class: "field search-field" }, search),
      dl));
    fillGlossary(dl);
  }

  function fillGlossary(dl) {
    clear(dl);
    var q = ui.glossFilter.trim().toLowerCase();
    var keys = Object.keys(G).filter(function (k) {
      if (!q) return true;
      var g = G[k];
      return (g.name + " " + g.short + " " + g.long).toLowerCase().indexOf(q) >= 0;
    });
    if (!keys.length) dl.appendChild(emptyState("bars", "No matching terms", "Try a different search."));
    keys.forEach(function (k) {
      dl.appendChild(h("div", { class: "gloss-item" },
        h("dt", { text: G[k].name }),
        h("dd", { text: G[k].short + " " + G[k].long })));
    });
  }

  /* ============================================================
     TAB 5: Settings
     ============================================================ */

  function csvCell(v) {
    var s = String(v === null || v === undefined ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stops spreadsheets running typed text as formulas
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvLine(cells) { return cells.map(csvCell).join(","); }

  function entriesCsv() {
    var rows = [csvLine(["date", "type", "category", "cost_kind", "amount", "items_sold", "note"])];
    data.entries.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (e) {
      var isRev = e.type === "revenue", info = C.catInfo(e.category);
      rows.push(csvLine([e.date, e.type, isRev ? "Sales" : info.label, isRev ? "" : info.kind, e.amount, e.qty || "", e.note || ""]));
    });
    return "﻿" + rows.join("\r\n") + "\r\n";
  }

  function summaryCsv() {
    var rows = [csvLine([period() + "_starting", "sales", "costs", "profit"])];
    C.groupByPeriod(data.entries, period()).forEach(function (g) {
      rows.push(csvLine([g.key, Math.round(g.revenue * 100) / 100, Math.round(g.cost * 100) / 100, Math.round(g.profit * 100) / 100]));
    });
    return "﻿" + rows.join("\r\n") + "\r\n";
  }

  function download(name, text, mime) {
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function renderSettings() {
    var root = clear(qs("#tab-settings"));
    var wrap = h("div", { class: "narrow" });
    root.appendChild(wrap);
    wrap.appendChild(hello("Settings", "Business details, display options and data. Everything is stored on this device."));

    var typeSel = h("select", { id: "s-type", value: data.settings.businessType,
      onchange: function (e) { chooseBusiness(e.target.value); showTab("settings"); } },
      B.LIST.map(function (b) { return h("option", { value: b.id, text: b.label }); }));
    var nameIn = h("input", { id: "s-name", type: "text", maxlength: "40", placeholder: "Business name", value: data.settings.businessName || "",
      oninput: function (e) { data.settings.businessName = e.target.value; persist(); updateHeader(); } });
    var curIn = h("input", { id: "s-cur", type: "text", maxlength: "4", list: "currencies", value: cur(), style: "max-width:140px",
      oninput: function (e) { data.settings.currency = e.target.value; persist(); } });
    var curList = h("datalist", { id: "currencies" }, ["$", "S$", "£", "€", "¥", "₹", "RM", "₱", "A$", "NZ$"].map(function (c) { return h("option", { value: c }); }));

    wrap.appendChild(h("div", { class: "card" },
      h("div", { class: "field" }, h("label", { for: "s-type", text: "Business type" }), typeSel),
      h("div", { class: "field" }, h("label", { for: "s-name", text: "Business name" }), nameIn),
      h("div", { class: "field" }, h("label", { for: "s-cur", text: "Currency symbol" }), curIn, curList),
      h("div", { class: "field" }, h("span", { class: "label", text: "Reporting period" }), periodSeg(false))));

    var fileIn = h("input", { type: "file", accept: ".json,application/json", id: "restore-file", hidden: true, onchange: restoreBackup });
    wrap.appendChild(h("div", { class: "card" },
      h("h3", { text: "Backup and export" }),
      h("div", { class: "btn-row", style: "margin-top:0" },
        h("button", { type: "button", class: "btn", text: "Download backup", onclick: function () { download("profitpal-backup-" + todayStr() + ".json", S.exportJson(data), "application/json"); } }),
        h("button", { type: "button", class: "btn btn-secondary", text: "Restore backup", onclick: function () { fileIn.click(); } }), fileIn),
      h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn btn-secondary", disabled: !data.entries.length, text: "Export transactions (CSV)", onclick: function () { download("profitpal-entries-" + todayStr() + ".csv", entriesCsv(), "text/csv"); } }),
        h("button", { type: "button", class: "btn btn-secondary", disabled: !data.entries.length, text: "Export " + ({ day: "daily", week: "weekly", month: "monthly" })[period()] + " summary (CSV)", onclick: function () { download("profitpal-summary-" + todayStr() + ".csv", summaryCsv(), "text/csv"); } }))));

    wrap.appendChild(h("div", { class: "card" },
      h("div", { class: "btn-row", style: "margin-top:0" },
        h("button", { type: "button", class: "btn btn-secondary", text: "Load example data", onclick: loadExample }),
        h("button", { type: "button", class: "btn btn-danger", text: "Delete all data", onclick: deleteAll }))));
  }

  function restoreBackup(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var restored = S.importJson(String(reader.result));
        if (!window.confirm("Replace all current data with this backup (" + restored.entries.length + " transactions)?")) return;
        data = restored;
        applyBusiness(); persist(); ui.draft = null;
        route("settings");
      } catch (err) {
        window.alert("This file could not be read: " + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function deleteAll() {
    if (!window.confirm("Delete all sales, costs, menu, stock and promotion plans? This cannot be undone.")) return;
    data = S.emptyData();
    data.welcomed = true;
    ui.draft = null;
    applyBusiness();
    persist();
    route();
  }

  /* ============================================================
     Start-up
     ============================================================ */

  function init() {
    applyBusiness();

    var tabButtons = TABS.map(function (t) { return qs("#t-" + t); });
    tabButtons.forEach(function (btn, i) {
      btn.addEventListener("click", function () { showTab(TABS[i], true); });
      btn.addEventListener("keydown", function (e) {
        var next = null;
        if (e.key === "ArrowRight") next = (i + 1) % TABS.length;
        else if (e.key === "ArrowLeft") next = (i + TABS.length - 1) % TABS.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = TABS.length - 1;
        if (next !== null) { e.preventDefault(); showTab(TABS[next]); tabButtons[next].focus(); }
      });
    });
    qs("#biz-chip").addEventListener("click", function () { ui.picking = true; route(); });

    var start = (window.location.hash || "").replace("#", "");
    if (start === "add" || start === "results") start = "business";
    ui.tab = TABS.indexOf(start) >= 0 ? start : "business";
    route();
    // Check expiry dates once a minute, so stock is removed even if the page stays open overnight.
    setInterval(function () {
      if (biz() && !ui.picking && applyExpiry()) route();
    }, 60000);
  }

  // The script sits at the end of the page, so the screens already exist. If it's ever moved, wait for them.
  if (qs("#tab-business")) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
