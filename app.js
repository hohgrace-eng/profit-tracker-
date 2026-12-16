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
  var TABS = ["business", "stock", "promo", "learn", "settings"];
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
    else if (name === "stock") renderStock();
    else if (name === "promo") renderPromo();
    else if (name === "learn") renderLearn();
    else if (name === "settings") renderSettings();
  }

  function updateHeader() {
    qs("#biz-name").textContent = (data.settings.businessName || "").trim();
    var b = biz(), chip = qs("#biz-chip");
    if (b) chip.textContent = b.label + " ▾";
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

  // Profit per day/week/month. baseGroups (optional) = the same chart without the entry being typed, so typed values show as a dashed preview.
  function buildChart(groups, mode, baseGroups) {
    if (!groups.length) return emptyChart("No data to chart yet");
    var p = period();
    var shown = groups.slice(-12);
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

    var W = 640, H = 340, L = 60, R = 14, T = 14, B_ = 40;
    var min = Math.min.apply(null, [0].concat(values)), max = Math.max.apply(null, [0].concat(values));
    if (max === min) max = min + 1;
    var nt = niceTicks(min, max, 4);
    var plotW = W - L - R, plotH = H - T - B_;
    function y(v) { return T + ((nt.hi - v) / (nt.hi - nt.lo)) * plotH; }
    var n = values.length, slot = plotW / n;
    function cx(i) { return L + slot * i + slot / 2; }

    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img",
      "aria-label": (mode === "running" ? "Running total profit" : "Profit") + " for the last " + n + " " + C.plural(n, pw()) + ". Latest: " + money(shown[shown.length - 1].profit) + " profit." });

    svg.appendChild(sv("defs", {}, sv("linearGradient", { id: "runGrad", x1: 0, y1: 0, x2: 0, y2: 1 },
      sv("stop", { offset: "0%", style: "stop-color:var(--chart-green);stop-opacity:.38" }),
      sv("stop", { offset: "100%", style: "stop-color:var(--chart-green);stop-opacity:0" }))));

    nt.ticks.forEach(function (t) {
      svg.appendChild(sv("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? "zero-line" : "grid-line" }));
      svg.appendChild(sv("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", class: "axis-text" }, axisMoney(t)));
    });

    if (mode === "running") {
      var pts = values.map(function (v, i) { return cx(i) + "," + y(v); });
      svg.appendChild(sv("polygon", { class: "run-area", points: cx(0) + "," + y(0) + " " + pts.join(" ") + " " + cx(n - 1) + "," + y(0) }));
      svg.appendChild(sv("polyline", { class: "run-line", points: pts.join(" ") }));
      values.forEach(function (v, i) {
        svg.appendChild(sv("circle", { class: "run-dot" + (i === n - 1 ? " latest" : ""), cx: cx(i), cy: y(v), r: i === n - 1 ? 6 : 4 }, sv("title", {}, shown[i].label + ": " + money(v))));
      });
    } else {
      var barW = Math.min(44, slot * 0.6);
      values.forEach(function (v, i) {
        var top = Math.min(y(v), y(0)), hgt = Math.max(Math.abs(y(v) - y(0)), v === 0 ? 2 : 1);
        var isPreview = baseGroups && baseMap[shown[i].key] !== shown[i].profit;
        svg.appendChild(sv("rect", { class: (v >= 0 ? "bar-pos" : "bar-neg") + (i === n - 1 ? " bar-latest" : "") + (isPreview ? " bar-preview" : ""), x: cx(i) - barW / 2, y: top, width: barW, height: hgt, rx: Math.min(9, barW / 2, hgt / 2 + 1) },
          sv("title", {}, shown[i].label + ": " + money(v) + " profit")));
      });
    }
    shown.forEach(function (g, i) {
      svg.appendChild(sv("text", { x: cx(i), y: H - B_ + 18, "text-anchor": "middle", class: "axis-text" }, shortLabel(g, p)));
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
    svg.appendChild(sv("text", { x: L + plotW / 2, y: H - 8, "text-anchor": "middle", class: "axis-title" }, "Extra " + biz().items + " sold per " + pw()));
    svg.appendChild(sv("text", { x: 14, y: T + plotH / 2, "text-anchor": "middle", class: "axis-title", transform: "rotate(-90 14 " + (T + plotH / 2) + ")" }, "Profit change vs. no promotion"));

    items.forEach(function (x) {
      svg.appendChild(sv("line", { class: "pl c" + x.i + (x.be === null ? " never" : ""),
        x1: X(0), y1: Y(x.line.intercept), x2: X(xmax), y2: Y(x.line.intercept + x.line.slope * xmax) }));
    });
    items.forEach(function (x) {
      if (x.be === null || x.be <= 0) return;
      svg.appendChild(sv("circle", { class: "pd c" + x.i, cx: X(x.be), cy: Y(0), r: 7 }));
      svg.appendChild(sv("text", { class: "pd-label", x: X(x.be), y: Y(0) - 13, "text-anchor": "middle" }, String(Math.ceil(x.be - 1e-9))));
    });
    return svg;
  }

  function figure(svg) { return h("figure", { class: "chart" }, svg); }

  /* ============================================================
     TAB 1: My business  (inputs left, live chart right)
     ============================================================ */

  function draft() {
    if (!ui.draft) ui.draft = { date: todayStr(), amount: "", category: "materials", qty: "", stockId: "" };
    return ui.draft;
  }

  function previewEntry() {
    var d = draft(), a = parseFloat(d.amount);
    if (!C.validDate(d.date) || !isFinite(a) || a <= 0) return null;
    var isRev = ui.entryType === "revenue";
    return { date: d.date, type: ui.entryType, category: isRev ? "sales" : d.category, amount: a };
  }

  function stockAlert() {
    var attention = data.stock.filter(function (it) { return C.stockStatus(it) !== "ok"; });
    if (!attention.length) return null;
    var names = attention.slice(0, 3).map(function (it) { return it.name; }).join(", ") + (attention.length > 3 ? " and " + (attention.length - 3) + " more" : "");
    return h("div", { class: "alert-card" },
      h("span", { class: "alert-ico" }, icon("alert")),
      h("div", { class: "alert-text" }, h("strong", { text: attention.length === 1 ? "1 item is low or out of stock" : attention.length + " items are low or out of stock" }), h("span", { text: names })),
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
    var recent = h("div", { class: "card", id: "recent-card" });
    left.appendChild(recent);
    left.appendChild(h("div", { class: "card", id: "costs-card" }));
    fillRecent(recent);
    fillCosts(qs("#costs-card"));
    renderSide();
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

    var stockField = null;
    if (isRev && data.stock.length) {
      stockField = h("div", { class: "field" },
        h("label", { for: "f-stock" }, "Deduct from stock ", h("span", { class: "opt", text: "(optional)" })),
        h("select", { id: "f-stock", value: d.stockId || "", onchange: function (e) { d.stockId = e.target.value; } },
          h("option", { value: "", text: "Don't change stock" }),
          data.stock.map(function (it) { return h("option", { value: it.id, text: it.name + " (" + it.qty + " in stock)" }); })));
    }

    var form = h("form", { novalidate: true, onsubmit: submitEntry },
      h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "f-date", text: "Date" }), dateIn),
        h("div", { class: "field" },
          h("label", { for: "f-amount", text: isRev ? "Sale amount" : "Cost amount" }),
          h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), amountIn))),
      extra,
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
    if (isRev && d.stockId && entry.qty) {
      var used = data.stock.filter(function (it) { return it.id === d.stockId; })[0];
      if (used) { used.qty = Math.max(0, used.qty - entry.qty); entry.note = used.name; }
    }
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
    var list = sortedEntries();
    var LIMIT = 8;
    var shown = ui.showAll ? list : list.slice(0, LIMIT);
    card.appendChild(h("div", { class: "card-head" },
      h("h3", { text: "Transactions" }),
      list.length ? h("span", { class: "count-badge", text: String(list.length) }) : null));
    if (!list.length) { card.appendChild(emptyState("bars", "No transactions yet", "Sales and costs you record will appear here.")); return; }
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
  }

  function setPeriod(p) {
    if (p === data.settings.period) return;
    data.settings.period = p;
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

  // The right-hand panel. Rebuilt on every keystroke so it always matches what's typed.
  function renderSide() {
    if (!sideEl) return;
    clear(sideEl);
    var prev = previewEntry();
    var withPrev = prev ? data.entries.concat([prev]) : data.entries;
    var k = C.kpis(withPrev, period());
    var groups = C.groupByPeriod(withPrev, period());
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
    var fig = figure(buildChart(groups, mode, baseGroups));
    if (ui.fresh) { fig.classList.add("anim"); ui.fresh = false; }
    card.appendChild(fig);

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

  function stockItem(id) { return data.stock.filter(function (it) { return it.id === id; })[0]; }

  function setStockQty(it, qty) {
    it.qty = Math.max(0, Math.floor(isFinite(qty) ? qty : 0));
    if (it.qty > it.max) it.max = it.qty; // a restock above the old "full" level raises it
    persist();
  }

  function stockCard(it) {
    var st = C.stockStatus(it);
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

    return h("div", { class: "stock-item " + st, "data-stock": it.id },
      h("div", { class: "stock-top" },
        h("h4", { text: it.name }),
        h("span", { class: "status " + st, text: STOCK_WORDS[st] })),
      h("div", { class: "stock-qty" }, h("span", { class: "stock-num", text: String(it.qty) }), h("span", { class: "stock-left", text: "in stock" })),
      h("div", { class: "level", role: "img", "aria-label": pct + " percent of full stock" }, h("div", { class: "level-fill", style: "width:" + Math.max(st === "out" ? 0 : 4, pct) + "%" })),
      h("div", { class: "stock-controls" },
        step("−", "One fewer " + it.name, -1, "sm-" + it.id), qtyIn, step("+", "One more " + it.name, 1, "sp-" + it.id),
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: "+ 10", "aria-label": "Restock 10 " + it.name, onclick: function () { setStockQty(it, it.qty + 10); renderStock(); } })),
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
    return h("form", { class: "card", novalidate: true, onsubmit: function (ev) {
        ev.preventDefault();
        var name = nameIn.value.trim(), qty = Math.floor(parseFloat(qtyIn.value));
        if (!name) { errorEl.textContent = "Enter an item name."; nameIn.focus(); return; }
        if (!isFinite(qty) || qty < 0) { errorEl.textContent = "Enter a quantity of 0 or more."; qtyIn.focus(); return; }
        var low = Math.floor(parseFloat(lowIn.value));
        if (!isFinite(low) || low < 0) low = Math.max(1, Math.round(qty * 0.25));
        var cost = parseFloat(costIn.value);
        data.stock.push({ id: S.newId(), name: name.slice(0, 40), qty: qty, low: low, max: Math.max(qty, low, 1), cost: isFinite(cost) && cost > 0 ? cost : 0 });
        persist(); renderStock(); focusId("st-name");
      } },
      h("div", { class: "card-head" }, h("h3", { text: "Add an item" })),
      h("div", { class: "field" }, h("label", { for: "st-name", text: "Item name" }), nameIn),
      h("div", { class: "grid-2" },
        h("div", { class: "field" }, h("label", { for: "st-qty", text: "Quantity in stock" }), qtyIn),
        h("div", { class: "field" }, h("label", { for: "st-low" }, "Low-stock alert ", h("span", { class: "opt", text: "(optional)" })), lowIn)),
      h("div", { class: "field" }, h("label", { for: "st-cost" }, "Cost per unit ", h("span", { class: "opt", text: "(optional)" })),
        h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), costIn)),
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
        statCard("s-green", "box", "Items tracked", String(sum.items), sum.units + " units in total"),
        statCard("s-yellow", "clock", "Low stock", String(sum.low), sum.low ? "At or below alert level" : "None"),
        statCard("s-coral", "out", "Out of stock", String(sum.out), sum.out ? "Unavailable to customers" : "None"),
        statCard("s-blue", "wallet", "Stock value", sum.value > 0 ? money(sum.value) : "–", sum.value > 0 ? "At cost" : "Add unit costs to see this")));
    }

    var list;
    if (!data.stock.length) {
      list = h("div", { class: "card" }, emptyState("box", "No items yet", "Add an item to track how many you have left and get an alert when stock runs low.",
        h("button", { type: "button", class: "btn btn-secondary", id: "stock-example", text: "Load example items", onclick: function () { data.stock = S.exampleStock(); persist(); renderStock(); } })));
    } else {
      var order = { out: 0, low: 1, ok: 2 };
      var sorted = data.stock.slice().sort(function (a, b) { return order[C.stockStatus(a)] - order[C.stockStatus(b)]; });
      list = h("div", { class: "stock-grid", id: "stock-list" }, sorted.map(stockCard));
    }
    root.appendChild(h("div", { class: "layout stock-layout" + (data.stock.length ? "" : " no-items") }, h("div", { class: "col" }, stockForm()), h("div", { class: "col list-col" }, list)));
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
      default:
        return [];
    }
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
    if (state.slots.length < 3) state.slots.push(slotFromIdea(idea)); else state.slots[2] = slotFromIdea(idea);
    persist();
    renderPromo();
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
        h("span", { text: s.label }));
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
        else num = r.extraSales === 0 ? "No extra sales needed" : r.extraSales + " extra " + biz().items + " per " + pw();
      }
      return h("div", { class: "rec-row" + (i === 0 ? " top" : "") },
        h("div", { class: "rec-main" },
          h("div", { class: "rec-name" }, p.idea.name, i === 0 ? h("span", { class: "badge badge-best", text: "Best fit" }) : null),
          h("div", { class: "rec-why", text: B.WHY[st][p.idea.type] })),
        h("div", { class: "rec-num" }, num, !r.error ? h("span", { class: "badge badge-" + r.risk.level, text: r.risk.label }) : null),
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: "Add", "aria-label": "Add " + p.idea.name, onclick: function () { addIdea(p.idea); } }));
    })));

    var shown = picks.map(function (p) { return p.idx; });
    var more = b.ideas.filter(function (idea, idx) { return shown.indexOf(idx) < 0; });
    if (more.length) {
      box.appendChild(h("div", { class: "rec-more-label", text: "Other options" }));
      box.appendChild(h("div", { class: "chips" }, more.map(function (idea) {
        return h("button", { type: "button", class: "idea", text: "+ " + idea.name, onclick: function () { addIdea(idea); } });
      })));
    }
  }

  function renderPromo() {
    var root = clear(qs("#tab-promo"));
    var state = promoState();
    var b = biz();
    var left = h("div", { class: "col" });
    promoSide = h("aside", { class: "side", "aria-label": "Promotion chart" });
    root.appendChild(hello("Promotions", "Compare promotions and see how many extra sales each one needs to cover its cost."));
    root.appendChild(h("div", { class: "layout" }, left, promoSide));

    recBox = h("div", { class: "card" });
    left.appendChild(recBox);

    left.appendChild(basicsCard(state));
    state.slots.forEach(function (slot, i) { left.appendChild(slotCard(state, slot, i)); });
    if (state.slots.length < 3) {
      left.appendChild(h("div", { class: "btn-row", style: "margin:0 0 16px" },
        h("button", { type: "button", class: "btn btn-secondary", text: "Add another promotion", onclick: function () {
          var used = state.slots.map(function (s) { return s.type; });
          var pick = ["percent", "bogo", "bundle", "sample", "stamp", "dollar"].filter(function (t) { return used.indexOf(t) < 0; })[0] || "percent";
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
      C.PROMO_TYPES.map(function (t) { return h("option", { value: t.id, text: typeLabel(t.id) }); }));

    return h("div", { class: "card promo-card c" + index },
      h("div", { class: "card-head" },
        h("h3", { text: "Promotion " + "ABC".charAt(index) + ": " + slot.name }),
        state.slots.length > 1
          ? h("button", { type: "button", class: "btn btn-danger btn-small", text: "Remove", "aria-label": "Remove promotion " + "ABC".charAt(index),
              onclick: function () { state.slots.splice(index, 1); persist(); renderPromo(); } })
          : null),
      h("div", { class: "field" }, typeSel),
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
    clear(promoSide);
    var legend = h("div", { class: "legend" }, results.map(function (r, i) {
      var slot = state.slots[i];
      var right;
      if (r.error) right = h("div", { class: "legend-num" }, h("small", { text: "Enter your numbers" }));
      else if (!r.feasible) right = h("div", { class: "legend-num" }, h("span", { class: "badge badge-loss", text: "Loses money" }));
      else {
        var unit = r.type === "sample" ? "new customers needed" : "extra " + biz().items + " per " + pw();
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
      legend));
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
    if (!window.confirm("Delete all sales, costs, stock and promotion plans? This cannot be undone.")) return;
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
  }

  // The script sits at the end of the page, so the screens already exist. If it's ever moved, wait for them.
  if (qs("#tab-business")) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
