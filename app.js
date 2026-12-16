/* app.js
 * Builds the screens and wires up the buttons. The maths is in calc.js,
 * saving is in storage.js, and the plain-English definitions are in glossary.js.
 *
 * Each tab has its own render function (renderAdd, renderResults, renderPromo,
 * renderLearn, renderSettings). To add a new tab: add a button + <section> in
 * index.html, add its name to TABS below, and write a renderXxx function.
 */
(function () {
  "use strict";

  var C = window.PPCalc;
  var S = window.PPStorage;
  var G = window.PPGlossary.GLOSSARY;

  var data = S.load();
  var TABS = ["add", "results", "promo", "learn", "settings"];
  var ui = {
    tab: "add",
    entryType: "revenue",   // "revenue" | "cost"
    draft: null,            // what's typed in the add form
    showAll: false,         // show every entry, or just the latest few
    chartMode: "period",    // "period" | "running"
    glossFilter: ""
  };
  var resultEls = [];       // result boxes in the promo planner
  var compareBox = null;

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
  // User-typed text always goes in as text (never HTML), so it can't inject anything.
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

  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function shortDate(dateStr) {
    var label = C.periodLabel(dateStr, "day");
    var y = dateStr.slice(0, 4);
    return y === String(new Date().getFullYear()) ? label : label + " " + y;
  }
  function focusId(id) { var n = document.getElementById(id); if (n) n.focus(); }

  function persist() {
    if (!S.save(data) && !persist.warned) {
      persist.warned = true;
      toast("Couldn't save in this browser (private mode or blocked storage?). Download a backup from Settings so you don't lose your numbers.");
    }
  }

  /* ============================================================
     (?) tooltips – any glossary term can be explained anywhere
     ============================================================ */

  function term(key, label) {
    var g = G[key];
    if (!g) return label || key;
    return h("span", { class: "term" },
      label || g.name,
      h("button", { type: "button", class: "tip", "data-term": key, "aria-label": "What does " + g.name + " mean?" }, "?"));
  }

  var tipEl = h("div", { class: "tooltip", role: "tooltip", id: "tooltip", hidden: true });
  var tipOwner = null, tipPinned = false;

  function showTip(btn) {
    var g = G[btn.getAttribute("data-term")];
    if (!g) return;
    clear(tipEl);
    tipEl.appendChild(h("strong", { text: g.name }));
    tipEl.appendChild(h("p", { class: "tt-short", text: g.short }));
    tipEl.appendChild(h("p", { text: g.long }));
    tipEl.hidden = false;
    tipOwner = btn;
    btn.setAttribute("aria-describedby", "tooltip");
    var r = btn.getBoundingClientRect();
    var vw = document.documentElement.clientWidth, vh = window.innerHeight || 700;
    var tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    var left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), Math.max(8, vw - tw - 8));
    var top = r.bottom + 8;
    if (top + th > vh - 8) top = Math.max(8, r.top - th - 8);
    tipEl.style.left = left + "px";
    tipEl.style.top = top + "px";
  }
  function hideTip() {
    tipEl.hidden = true;
    if (tipOwner) tipOwner.removeAttribute("aria-describedby");
    tipOwner = null; tipPinned = false;
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest(".tip") : null;
    if (b) {
      e.preventDefault();
      if (tipOwner === b && tipPinned) hideTip(); else { showTip(b); tipPinned = true; }
      return;
    }
    if (!tipEl.hidden && !(e.target.closest && e.target.closest("#tooltip"))) hideTip();
  });
  document.addEventListener("mouseover", function (e) {
    var b = e.target.closest ? e.target.closest(".tip") : null;
    if (b && !tipPinned) showTip(b);
  });
  document.addEventListener("mouseout", function (e) {
    var b = e.target.closest ? e.target.closest(".tip") : null;
    if (b && !tipPinned) hideTip();
  });
  document.addEventListener("focusin", function (e) {
    var b = e.target.closest ? e.target.closest(".tip") : null;
    if (b && !tipPinned) showTip(b);
  });
  document.addEventListener("focusout", function (e) {
    var b = e.target.closest ? e.target.closest(".tip") : null;
    if (b && !tipPinned) hideTip();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") hideTip(); });
  window.addEventListener("scroll", function () { if (!tipEl.hidden) hideTip(); }, { passive: true });

  /* ============================================================
     Toast (small message at the bottom, with optional Undo)
     ============================================================ */

  var toastTimer = null;
  function toast(msg, actionLabel, action) {
    var t = qs("#toast");
    clear(t);
    t.appendChild(h("span", { text: msg }));
    if (actionLabel) {
      t.appendChild(h("button", { type: "button", class: "toast-btn", text: actionLabel, onclick: function () { hideToast(); action(); } }));
    }
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 7000);
  }
  function hideToast() { qs("#toast").hidden = true; }

  /* ============================================================
     Tabs
     ============================================================ */

  function showTab(name, fromClick) {
    if (TABS.indexOf(name) < 0) name = "add";
    hideTip();
    ui.tab = name;
    TABS.forEach(function (t) {
      var panel = qs("#tab-" + t), btn = qs("#t-" + t);
      panel.hidden = t !== name;
      btn.setAttribute("aria-selected", String(t === name));
      btn.setAttribute("tabindex", t === name ? "0" : "-1");
    });
    render(name);
    try { if (window.history && history.replaceState) history.replaceState(null, "", "#" + name); } catch (e) { /* ignore */ }
    if (fromClick) window.scrollTo(0, 0);
  }

  function render(name) {
    if (name === "add") renderAdd();
    else if (name === "results") renderResults();
    else if (name === "promo") renderPromo();
    else if (name === "learn") renderLearn();
    else if (name === "settings") renderSettings();
  }

  function updateHeader() {
    var name = (data.settings.businessName || "").trim();
    qs("#biz-name").textContent = name || "Track your profit. Test your promos.";
  }

  /* ============================================================
     TAB 1: Add numbers
     ============================================================ */

  function draft() {
    if (!ui.draft) ui.draft = { date: todayStr(), amount: "", category: "materials", qty: "", note: "" };
    return ui.draft;
  }

  function renderAdd() {
    var root = clear(qs("#tab-add"));
    if (!data.welcomed) root.appendChild(welcomeCard());
    root.appendChild(entryCard());
    root.appendChild(recentCard());
  }

  function welcomeCard() {
    return h("div", { class: "card welcome" },
      h("h2", { text: "Welcome to ProfitPal 👋" }),
      h("p", { text: "A simple way to see whether your student business is really making money, and to test a promotion before you spend a cent on it. No business experience needed." }),
      h("ol", { class: "steps" },
        h("li", null, h("span", null, h("strong", { text: "Add numbers. " }), "Each time you make a sale or spend money, jot it down here.")),
        h("li", null, h("span", null, h("strong", { text: "See your results. " }), "Check your profit, a simple chart and plain-English tips.")),
        h("li", null, h("span", null, h("strong", { text: "Plan a promo. " }), "Find out how many extra customers a discount needs before it pays off."))),
      h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn", text: "Start with my own numbers", onclick: startFresh }),
        h("button", { type: "button", class: "btn btn-secondary", text: "Explore with example data", onclick: loadExample })));
  }

  function startFresh() {
    data.welcomed = true; persist(); renderAdd(); focusId("f-amount");
  }

  function loadExample() {
    data.entries = data.entries.concat(S.exampleEntries(todayStr()));
    data.welcomed = true;
    persist();
    showTab("results", true);
    toast("Example loaded: a pretend cupcake stall. You can delete it any time in Settings.");
  }

  function setEntryType(type) {
    ui.entryType = type;
    renderAdd();
    focusId("seg-" + type);
  }

  function entryCard() {
    var d = draft();
    var isRev = ui.entryType === "revenue";
    var errorEl = h("p", { class: "error", id: "form-error", role: "alert" });

    var seg = h("div", { class: "seg seg-wide", role: "group", "aria-label": "What are you adding?" },
      h("button", { type: "button", id: "seg-revenue", "aria-pressed": String(isRev), text: "💵 I made a sale", onclick: function () { setEntryType("revenue"); } }),
      h("button", { type: "button", id: "seg-cost", "aria-pressed": String(!isRev), text: "🧾 I spent money", onclick: function () { setEntryType("cost"); } }));

    var dateIn = h("input", { id: "f-date", type: "date", value: d.date, oninput: function (e) { d.date = e.target.value; } });
    var amountIn = h("input", {
      id: "f-amount", type: "number", inputmode: "decimal", min: "0", step: "any",
      placeholder: isRev ? "e.g. 45" : "e.g. 12.50", value: d.amount,
      oninput: function (e) { d.amount = e.target.value; }
    });

    var extra;
    if (isRev) {
      extra = h("div", { class: "field" },
        h("label", { for: "f-qty" }, "How many items did you sell? ", h("span", { class: "opt", text: "(optional)" })),
        h("input", { id: "f-qty", type: "number", inputmode: "numeric", min: "0", step: "1", placeholder: "e.g. 15", value: d.qty, oninput: function (e) { d.qty = e.target.value; } }),
        h("p", { class: "hintline", text: "Fill this in and the Promo planner can work out your price and normal sales for you." }));
    } else {
      var catHint = h("p", { class: "hintline", id: "cat-hint" });
      var catSel = h("select", {
        id: "f-cat", value: d.category,
        onchange: function (e) { d.category = e.target.value; updateCatHint(catHint, d.category); }
      }, C.COST_CATEGORIES.map(function (c) { return h("option", { value: c.id, text: c.label }); }));
      updateCatHint(catHint, d.category);
      extra = h("div", { class: "field" },
        h("label", { for: "f-cat" }, "What was it for?"), catSel, catHint);
    }

    var noteIn = h("input", { id: "f-note", type: "text", maxlength: "120", placeholder: isRev ? "e.g. Saturday market stall" : "e.g. Flour and sugar", value: d.note, oninput: function (e) { d.note = e.target.value; } });

    var form = h("form", { novalidate: true, onsubmit: submitEntry },
      h("div", { class: "grid grid-2" },
        h("div", { class: "field" },
          h("label", { for: "f-date" }, "Date"), dateIn),
        h("div", { class: "field" },
          h("label", { for: "f-amount" }, isRev ? term("revenue", "How much did customers pay?") : term("cost", "How much did you spend?")),
          h("div", { class: "input-group" }, h("span", { class: "affix pre", text: cur() }), amountIn))),
      extra,
      h("div", { class: "field" },
        h("label", { for: "f-note" }, "Note ", h("span", { class: "opt", text: "(optional)" })), noteIn),
      errorEl,
      h("button", { type: "submit", class: "btn", text: isRev ? "Add this sale" : "Add this cost" }));

    return h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h2", { text: "Add a number" })),
      seg, h("div", { style: "height:14px" }), form);
  }

  function updateCatHint(node, categoryId) {
    clear(node);
    var info = C.catInfo(categoryId);
    if (info.kind === "variable") {
      append(node, [term("variablecost", "Variable cost"), " (part of ", term("cogs", "COGS"), "): it grows with every item you sell."]);
    } else {
      append(node, [term("fixedcost", "Fixed cost"), ": you pay it no matter how much you sell."]);
    }
  }

  function submitEntry(ev) {
    ev.preventDefault();
    var d = draft(), isRev = ui.entryType === "revenue";
    var errorEl = qs("#form-error");
    var amount = parseFloat(d.amount);
    var err = null, focusTarget = null;

    if (!C.validDate(d.date)) { err = "Pick the date this happened."; focusTarget = "f-date"; }
    else if (!isFinite(amount) || amount <= 0) { err = "Enter an amount bigger than 0."; focusTarget = "f-amount"; }
    else if (isRev && d.qty !== "" && !(parseFloat(d.qty) > 0)) { err = "“Items sold” should be a number above 0, or leave it blank."; focusTarget = "f-qty"; }

    if (err) { errorEl.textContent = err; focusId(focusTarget); return; }

    var entry = {
      id: S.newId(), date: d.date, type: ui.entryType,
      category: isRev ? "sales" : d.category,
      amount: Math.round(amount * 100) / 100,
      note: (d.note || "").trim().slice(0, 120)
    };
    if (isRev && d.qty !== "") entry.qty = Math.max(1, Math.round(parseFloat(d.qty)));
    data.entries.push(entry);
    persist();

    d.amount = ""; d.qty = ""; d.note = "";
    renderAdd();
    focusId("f-amount");
    toast((isRev ? "Sale added: " : "Cost added: ") + money(entry.amount) + ". Nice work keeping track!");
  }

  function sortedEntries() {
    return data.entries
      .map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) {
        if (a.e.date !== b.e.date) return a.e.date < b.e.date ? 1 : -1;
        return b.i - a.i;
      })
      .map(function (x) { return x.e; });
  }

  function recentCard() {
    var list = sortedEntries();
    var LIMIT = 8;
    var shown = ui.showAll ? list : list.slice(0, LIMIT);
    var card = h("div", { class: "card" },
      h("div", { class: "card-head" },
        h("h2", { text: list.length > LIMIT && !ui.showAll ? "Latest entries" : "Your entries" }),
        list.length ? h("span", { class: "muted small", text: list.length + (list.length === 1 ? " entry" : " entries") }) : null));
    if (!list.length) {
      card.appendChild(h("p", { class: "muted", text: "Nothing here yet. Add your first sale or cost above and it will show up here." }));
      return card;
    }
    card.appendChild(h("ul", { class: "entries" }, shown.map(entryRow)));
    if (list.length > LIMIT) {
      card.appendChild(h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn btn-secondary btn-small", text: ui.showAll ? "Show fewer" : "Show all " + list.length, onclick: function () { ui.showAll = !ui.showAll; renderAdd(); } })));
    }
    return card;
  }

  function entryRow(e) {
    var isRev = e.type === "revenue";
    var title = isRev ? "Sales" + (e.qty ? " · " + e.qty + (e.qty === 1 ? " item" : " items") : "") : C.catInfo(e.category).label;
    var sub = shortDate(e.date) + (e.note ? " · " + e.note : "");
    return h("li", { class: "entry" },
      h("span", { class: "pill " + (isRev ? "pill-revenue" : "pill-cost"), text: isRev ? "Sale" : "Cost" }),
      h("div", { class: "entry-main" },
        h("div", { class: "entry-title", text: title }),
        h("div", { class: "entry-sub", text: sub })),
      h("div", { class: "entry-amt " + (isRev ? "pos" : "neg"), text: (isRev ? "+" : "−") + money(C.num(e.amount)) }),
      h("button", { type: "button", class: "icon-btn", "aria-label": "Delete this entry", title: "Delete", text: "✕", onclick: function () { deleteEntry(e.id); } }));
  }

  function deleteEntry(id) {
    var idx = -1;
    data.entries.forEach(function (e, i) { if (e.id === id) idx = i; });
    if (idx < 0) return;
    var removed = data.entries.splice(idx, 1)[0];
    persist();
    render(ui.tab);
    toast("Entry deleted.", "Undo", function () {
      data.entries.splice(Math.min(idx, data.entries.length), 0, removed);
      persist();
      render(ui.tab);
    });
  }

  /* ============================================================
     TAB 2: My results
     ============================================================ */

  function setPeriod(p) {
    if (p === data.settings.period) return;
    data.settings.period = p;
    var resetPromo = false;
    if (data.promo) {
      var sug = C.suggestFromTracker(data.entries, p);
      resetPromo = String(data.promo.basics.baseline || "") !== "";
      data.promo.basics.baseline = sug.baseline === null ? "" : String(sug.baseline);
    }
    persist();
    render(ui.tab);
    if (resetPromo) toast("Heads up: “normal sales” in the Promo planner was updated for the new time period.");
  }

  function periodSeg() {
    var opts = [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]];
    return h("div", { class: "seg", role: "group", "aria-label": "Group my results by" },
      opts.map(function (o) {
        return h("button", { type: "button", "aria-pressed": String(period() === o[0]), text: o[1], onclick: function () { setPeriod(o[0]); } });
      }));
  }

  function kpi(label, value, sub, valueClass) {
    return h("div", { class: "kpi" },
      h("div", { class: "kpi-label" }, label),
      h("div", { class: "kpi-value " + (valueClass || "") }, value),
      sub ? h("div", { class: "kpi-sub" }, sub) : null);
  }

  function renderResults() {
    var root = clear(qs("#tab-results"));
    root.appendChild(h("h2", { class: "page-title", text: "How is my business doing?" }));

    if (!data.entries.length) {
      root.appendChild(h("div", { class: "card" },
        h("p", { text: "Once you add a few sales and costs, your profit, chart and tips will appear here." }),
        h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn", text: "Add my first numbers", onclick: function () { showTab("add", true); } }),
          h("button", { type: "button", class: "btn btn-secondary", text: "See an example", onclick: loadExample }))));
      return;
    }

    var k = C.kpis(data.entries, period());
    var groups = C.groupByPeriod(data.entries, period());
    var word = pw();

    root.appendChild(h("div", { class: "card" },
      h("div", { class: "card-head" }, h("span", { class: "label", text: "Show my results by:" }), periodSeg())));

    // Headline numbers
    var marginText = k.margin === null ? "–" : C.fmtPct(k.margin);
    var marginSub = k.margin === null ? "Add a sale to see this"
      : k.margin >= 0 ? "You keep about " + Math.round(k.margin) + " cents of every " + cur() + "1 you sell"
      : "You're spending more than you earn";
    root.appendChild(h("div", { class: "grid grid-4", style: "margin-bottom:16px" },
      kpi(term("profit", "Profit so far"), money(k.profit), "Sales " + money(k.revenue) + " − costs " + money(k.costs), k.profit >= 0 ? "pos-text" : "neg-text"),
      kpi(term("margin", "Profit margin"), marginText, marginSub, k.margin !== null && k.margin < 0 ? "neg-text" : ""),
      kpi("Average profit per " + word, money(k.avgProfit), "over " + k.periods + " " + C.plural(k.periods, word), k.avgProfit >= 0 ? "pos-text" : "neg-text"),
      kpi("Best " + word, k.best ? money(k.best.profit) : "–", k.best ? k.best.label : "", k.best && k.best.profit < 0 ? "neg-text" : "")));

    root.appendChild(breakEvenCard(k, word));
    root.appendChild(chartCard(groups, word));
    root.appendChild(insightsCard());
    root.appendChild(costsCard());
  }

  function breakEvenCard(k, word) {
    var card = h("div", { class: "card" }, h("div", { class: "card-head" }, h("h2", null, term("breakeven", "Break-even"))));
    if (k.costs <= 0) {
      card.appendChild(h("p", { class: "muted", text: "Add some costs and sales to see how close you are to earning everything back." }));
      return card;
    }
    var recovered = Math.min(100, (k.revenue / k.costs) * 100);
    var done = k.profit >= 0;
    card.appendChild(h("p", { text: done
      ? "You've earned back all of your costs so far. 🎉 Every extra sale is now profit."
      : "You've earned back " + Math.floor(recovered) + "% of everything you've spent." }));
    card.appendChild(h("div", { class: "progress" + (done ? " done" : ""), role: "img", "aria-label": Math.floor(recovered) + " percent of costs earned back" },
      h("div", { style: "width:" + recovered + "%" })));
    var be = k.breakEven;
    if (be.known && be.possible) {
      if (!done && be.shortfallToDate > 0) {
        card.appendChild(h("p", { class: "small", text: "About " + money(be.shortfallToDate) + " more in sales would get you to break-even." }));
      }
      if (be.neededPerPeriod > 0) {
        card.appendChild(h("p", { class: "small muted", text: "In a typical " + word + ", your costs need about " + money(be.neededPerPeriod) + " of sales to be covered. You're averaging " + money(be.avgPerPeriod) + "." }));
      }
    } else if (be.known && !be.possible) {
      card.appendChild(h("p", { class: "small", text: "Right now making your items costs more than you sell them for, so selling more won't reach break-even. Check your prices." }));
    }
    return card;
  }

  function insightsCard() {
    var list = C.insights(data.entries, { currency: cur(), period: period() });
    var icons = { good: "✅", warn: "⚠️", tip: "💡" };
    return h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h2", { text: "What your numbers are saying" })),
      h("ul", { class: "insights" }, list.map(function (i) {
        return h("li", { class: "insight insight-" + i.kind },
          h("span", { class: "insight-icon", "aria-hidden": "true", text: icons[i.kind] || "💡" }),
          h("p", { text: i.text }));
      })));
  }

  function costsCard() {
    var cats = C.costByCategory(data.entries);
    var card = h("div", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Where your money goes" })));
    if (!cats.length) {
      card.appendChild(h("p", { class: "muted", text: "No costs added yet." }));
      return card;
    }
    card.appendChild(h("div", { class: "bars" }, cats.map(function (c) {
      return h("div", null,
        h("div", { class: "bar-row-top" },
          h("span", null, c.label, c.kind === "variable" ? h("span", { class: "muted small", text: "  · COGS" }) : null),
          h("strong", { text: money(c.amount) + " · " + C.fmtPct(c.pct) })),
        h("div", { class: "bar-track" }, h("div", { class: "bar-fill " + c.kind, style: "width:" + Math.max(2, c.pct) + "%" })));
    })));
    card.appendChild(h("p", { class: "hintline", style: "margin-top:12px" },
      "Orange costs grow with every sale (", term("cogs", "COGS"), "). Teal costs are ", term("fixedcost", "fixed"), "."));
    return card;
  }

  /* ---------- Chart (plain SVG, no libraries) ---------- */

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

  function axisMoney(v) {
    var abs = Math.abs(v);
    if (abs >= 1000) {
      var k = (abs / 1000).toFixed(abs >= 10000 ? 0 : 1).replace(/\.0$/, "");
      return (v < 0 ? "-" : "") + cur() + k + "k";
    }
    return money(v);
  }

  function shortLabel(g, p) {
    if (p === "week") return g.label.replace("Wk of ", "");
    if (p === "month") return g.label.slice(0, 3);
    return g.label;
  }

  function buildChart(groups, mode) {
    var p = period();
    var shown = groups.slice(-12);
    var offset = groups.length - shown.length;
    var values;
    if (mode === "running") {
      var run = 0;
      var all = groups.map(function (g) { run += g.profit; return run; });
      values = all.slice(offset);
    } else {
      values = shown.map(function (g) { return g.profit; });
    }

    var W = 640, H = 280, L = 58, R = 14, T = 14, B = 38;
    var min = Math.min.apply(null, [0].concat(values)), max = Math.max.apply(null, [0].concat(values));
    if (max === min) max = min + 1;
    var nt = niceTicks(min, max, 4);
    var plotW = W - L - R, plotH = H - T - B;
    function y(v) { return T + ((nt.hi - v) / (nt.hi - nt.lo)) * plotH; }
    var n = values.length, slot = plotW / n;
    function cx(i) { return L + slot * i + slot / 2; }

    var svg = sv("svg", { viewBox: "0 0 " + W + " " + H, role: "img" });
    var latest = shown[shown.length - 1];
    svg.setAttribute("aria-label", (mode === "running" ? "Line chart of your running total profit" : "Bar chart of profit") +
      " for the last " + n + " " + C.plural(n, pw()) + ". Latest " + pw() + ": " + money(latest.profit) + " profit. The table below the chart lists every number.");

    nt.ticks.forEach(function (t) {
      svg.appendChild(sv("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? "zero-line" : "grid-line" }));
      svg.appendChild(sv("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end", class: "axis-text" }, axisMoney(t)));
    });

    if (mode === "running") {
      var pts = values.map(function (v, i) { return cx(i) + "," + y(v); });
      svg.appendChild(sv("polygon", { class: "run-area", points: cx(0) + "," + y(0) + " " + pts.join(" ") + " " + cx(n - 1) + "," + y(0) }));
      svg.appendChild(sv("polyline", { class: "run-line", points: pts.join(" ") }));
      values.forEach(function (v, i) {
        svg.appendChild(sv("circle", { class: "run-dot", cx: cx(i), cy: y(v), r: 4 }, sv("title", {}, shown[i].label + ": " + money(v) + " so far")));
      });
    } else {
      var barW = Math.min(46, slot * 0.62);
      values.forEach(function (v, i) {
        var top = Math.min(y(v), y(0)), hgt = Math.max(Math.abs(y(v) - y(0)), v === 0 ? 2 : 1);
        svg.appendChild(sv("rect", { class: v >= 0 ? "bar-pos" : "bar-neg", x: cx(i) - barW / 2, y: top, width: barW, height: hgt, rx: 3 },
          sv("title", {}, shown[i].label + ": " + money(v) + " profit")));
      });
    }

    shown.forEach(function (g, i) {
      svg.appendChild(sv("text", { x: cx(i), y: H - B + 18, "text-anchor": "middle", class: "axis-text" }, shortLabel(g, p)));
    });
    return svg;
  }

  function chartCard(groups, word) {
    var mode = ui.chartMode;
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" },
      h("h2", { text: "Profit over time" }),
      h("div", { class: "seg", role: "group", "aria-label": "Chart type" },
        h("button", { type: "button", "aria-pressed": String(mode === "period"), text: "Each " + word, onclick: function () { ui.chartMode = "period"; renderResults(); } }),
        h("button", { type: "button", "aria-pressed": String(mode === "running"), text: "Running total", onclick: function () { ui.chartMode = "running"; renderResults(); } }))));

    var caption = mode === "running"
      ? "Your total profit added up over time. When the line is above the dashed zero line, you've earned back everything you've spent."
      : "Green bars are " + word + "s where you made money, red bars are " + word + "s where you lost money.";
    card.appendChild(h("figure", { class: "chart" }, buildChart(groups, mode), h("figcaption", { text: caption + (groups.length > 12 ? " Showing the latest 12." : "") })));

    var rows = groups.slice(-60).reverse().map(function (g) {
      return h("tr", null,
        h("th", { scope: "row", text: g.label }),
        h("td", { class: "num", text: money(g.revenue) }),
        h("td", { class: "num", text: money(g.cost) }),
        h("td", { class: "num " + (g.profit >= 0 ? "pos-text" : "neg-text"), text: money(g.profit) }));
    });
    card.appendChild(h("details", null,
      h("summary", { text: "See the numbers" }),
      h("div", { class: "table-wrap" },
        h("table", null,
          h("thead", null, h("tr", null,
            h("th", { text: C.periodWord(period()).charAt(0).toUpperCase() + C.periodWord(period()).slice(1) }),
            h("th", { class: "num", text: "Sales" }), h("th", { class: "num", text: "Costs" }), h("th", { class: "num", text: "Profit" }))),
          h("tbody", null, rows)))));
    return card;
  }

  /* ============================================================
     TAB 3: Promo planner
     ============================================================ */

  function fieldsFor(type) {
    var c = cur();
    var setup = { key: "fixed", label: "Set-up cost", optional: true, unit: c, side: "pre", def: "", ph: "0",
      hint: "One-off costs for this promo, like printing posters or boosting a post." };
    switch (type) {
      case "percent":
        return [{ key: "discount", label: "Discount", unit: "%", side: "post", def: "20", term: "discount", ph: "20" }, setup];
      case "dollar":
        return [{ key: "discount", label: "Amount off each item", unit: c, side: "pre", def: "0.50", term: "discount", ph: "0.50" }, setup];
      case "bogo":
        return [
          { key: "buy", label: "Customer buys", unit: "items", side: "post", def: "1", ph: "1" },
          { key: "free", label: "…and gets free", unit: "items", side: "post", def: "1", ph: "1" },
          setup];
      case "bundle":
        return [
          { key: "bundlePrice", label: "Price of the whole bundle", unit: c, side: "pre", def: "", ph: "e.g. 4", hint: "Your main item (from “Your basics”) plus the extras below." },
          { key: "a1price", label: "Extra item 1: normal price", unit: c, side: "pre", def: "", ph: "e.g. 2" },
          { key: "a1cost", label: "Extra item 1: what it costs you", unit: c, side: "pre", def: "", ph: "e.g. 0.50" },
          { key: "a2price", label: "Extra item 2: normal price", optional: true, unit: c, side: "pre", def: "", ph: "" },
          { key: "a2cost", label: "Extra item 2: what it costs you", optional: true, unit: c, side: "pre", def: "", ph: "" },
          setup];
      case "sample":
        return [
          { key: "samples", label: "How many free samples?", unit: "samples", side: "post", def: "50", ph: "50" },
          { key: "sampleCost", label: "Cost of each sample", optional: true, unit: c, side: "pre", def: "", ph: "Same as cost per item", hint: "Leave blank to use your cost per item." },
          { key: "conversion", label: "Of those, how many will you win as customers?", unit: "%", side: "post", def: "10", ph: "10", hint: "A cautious guess is best. 5–15% is common." },
          { key: "repeat", label: "Times each new customer buys", unit: "times", side: "post", def: "2", ph: "2", hint: "Counting their first purchase." },
          setup];
      case "stamp":
        return [
          { key: "stamps", label: "Purchases needed for a free reward", unit: "purchases", side: "post", def: "5", ph: "5" },
          { key: "share", label: "Share of your customers who'd join", unit: "%", side: "post", def: "50", ph: "50", hint: "Not everyone will bother. 30–60% is typical." },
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
  function newSlot(type) { return { type: type, params: defaultParams(type) }; }
  function fill(v) { return v === null || v === undefined ? "" : String(v); }

  function promoState() {
    if (!data.promo) {
      var sug = C.suggestFromTracker(data.entries, period());
      data.promo = {
        basics: { price: fill(sug.price), cost: fill(sug.unitCost), baseline: fill(sug.baseline) },
        slots: [newSlot("percent")]
      };
      persist();
    }
    return data.promo;
  }

  function toCalcParams(slot) {
    var p = slot.params || {};
    if (slot.type === "bundle") {
      return {
        bundlePrice: p.bundlePrice, fixed: p.fixed,
        addons: [{ price: p.a1price, cost: p.a1cost }, { price: p.a2price, cost: p.a2cost }]
      };
    }
    return p;
  }

  function renderPromo() {
    var root = clear(qs("#tab-promo"));
    var state = promoState();
    resultEls = [];

    root.appendChild(h("h2", { class: "page-title", text: "Will my promo actually pay off?" }));
    root.appendChild(h("p", { class: "lead", text: "A discount feels generous, but it also shrinks what you earn on every sale. Try an idea here first and see how many extra customers it needs. Compare up to three promos side by side." }));

    root.appendChild(basicsCard(state));
    state.slots.forEach(function (slot, i) { root.appendChild(slotCard(state, slot, i)); });

    if (state.slots.length < 3) {
      root.appendChild(h("div", { class: "btn-row", style: "margin:0 0 16px" },
        h("button", { type: "button", class: "btn btn-secondary", text: "➕ Add another promo to compare", onclick: function () {
          var used = state.slots.map(function (s) { return s.type; });
          var pick = ["percent", "bogo", "bundle", "sample", "stamp", "dollar"].filter(function (t) { return used.indexOf(t) < 0; })[0] || "percent";
          state.slots.push(newSlot(pick));
          persist(); renderPromo();
          focusId("slot-type-" + (state.slots.length - 1));
        } })));
    }

    compareBox = h("div", { id: "promo-compare" });
    root.appendChild(compareBox);
    root.appendChild(h("p", { class: "hintline", text: "These numbers assume each promo runs for one " + pw() + ", and that your regular customers use the deal too (the cautious way to look at it). Real life will vary, so treat the answers as a guide." }));
    updatePromoResults();
  }

  function basicsCard(state) {
    var b = state.basics;
    var sug = C.suggestFromTracker(data.entries, period());
    var haveSug = sug.price !== null;

    function numField(key, labelNode, prefix, ph, hint) {
      var id = "b-" + key;
      var input = h("input", { id: id, type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: ph, value: b[key],
        oninput: function (e) { b[key] = e.target.value; persist(); updatePromoResults(); } });
      return h("div", { class: "field" },
        h("label", { for: id }, labelNode),
        prefix ? h("div", { class: "input-group" }, h("span", { class: "affix pre", text: prefix }), input) : input,
        hint ? h("p", { class: "hintline", text: hint }) : null);
    }

    return h("div", { class: "card" },
      h("div", { class: "card-head" }, h("h3", { text: "1. Your basics" })),
      h("div", { class: "grid grid-3" },
        numField("price", "Normal price of one item", cur(), "e.g. 3"),
        numField("cost", term("unitcost", "What one item costs you"), cur(), "e.g. 1"),
        numField("baseline", term("baseline", "Normal sales per " + pw()), "", "e.g. 40", "A rough guess is fine.")),
      h("div", { class: "btn-row", style: "margin-top:0" },
        h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: !haveSug, text: "Fill from my tracker", onclick: function () {
          if (sug.price !== null) b.price = String(sug.price);
          if (sug.unitCost !== null) b.cost = String(sug.unitCost);
          if (sug.baseline !== null) b.baseline = String(sug.baseline);
          persist(); renderPromo(); toast("Filled in from your tracker. Change any number to try “what if”.");
        } })),
      h("p", { class: "hintline", text: haveSug
        ? "Your tracker has enough information to suggest these numbers. You can edit them any time."
        : "Tip: when you add a sale, fill in “how many items” and ProfitPal can fill these in for you." }));
  }

  function slotCard(state, slot, index) {
    var name = "Promo " + "ABC".charAt(index);
    var typeSel = h("select", {
      id: "slot-type-" + index, "aria-label": name + " type", value: slot.type,
      onchange: function (e) { slot.type = e.target.value; slot.params = defaultParams(slot.type); persist(); renderPromo(); focusId("slot-type-" + index); }
    }, C.PROMO_TYPES.map(function (t) { return h("option", { value: t.id, text: t.label }); }));

    var resultBox = h("div", { class: "result", "aria-live": "polite" });
    resultEls[index] = resultBox;

    return h("div", { class: "card promo-card" },
      h("div", { class: "card-head" },
        h("h3", { text: (index === 0 ? "2. " : "") + name }),
        state.slots.length > 1
          ? h("button", { type: "button", class: "btn btn-danger btn-small", text: "Remove", "aria-label": "Remove " + name, onclick: function () { state.slots.splice(index, 1); persist(); renderPromo(); } })
          : null),
      h("div", { class: "field" }, h("label", { for: "slot-type-" + index, text: "What kind of promo?" }), typeSel),
      h("div", { class: "promo-fields" }, fieldsFor(slot.type).map(function (f) { return promoField(slot, f, index); })),
      resultBox);
  }

  function promoField(slot, f, index) {
    var id = "p" + index + "-" + f.key;
    var input = h("input", { id: id, type: "number", inputmode: "decimal", min: "0", step: "any", placeholder: f.ph || "", value: slot.params[f.key],
      oninput: function (e) { slot.params[f.key] = e.target.value; persist(); updatePromoResults(); } });
    var group = h("div", { class: "input-group" },
      f.side === "pre" ? h("span", { class: "affix pre", text: f.unit }) : null,
      input,
      f.side === "post" ? h("span", { class: "affix post", text: f.unit }) : null);
    return h("div", { class: "field" },
      h("label", { for: id }, f.term ? term(f.term, f.label) : f.label, f.optional ? h("span", { class: "opt", text: " (optional)" }) : null),
      group,
      f.hint ? h("p", { class: "hintline", text: f.hint }) : null);
  }

  function updatePromoResults() {
    var state = data.promo;
    if (!state || ui.tab !== "promo") return;
    var basics = { price: state.basics.price, cost: state.basics.cost, baseline: state.basics.baseline, period: period(), currency: cur() };
    var results = state.slots.map(function (slot) { return C.calcPromo(slot.type, basics, toCalcParams(slot)); });
    results.forEach(function (r, i) { if (resultEls[i]) fillResult(resultEls[i], r); });
    fillCompare(state, results);
  }

  function stat(label, value) {
    return h("div", { class: "stat" }, h("div", { class: "stat-label", text: label }), h("div", { class: "stat-value", text: value }));
  }

  function fillResult(box, r) {
    clear(box);
    if (r.error) {
      box.appendChild(h("p", { class: "hint", text: r.error }));
      return;
    }
    box.appendChild(h("div", { class: "result-head" },
      h("p", { class: "result-headline", text: r.headline }),
      h("span", { class: "badge badge-" + r.risk.level, text: r.risk.label })));

    if (r.feasible && r.growthPct !== null) {
      box.appendChild(h("div", { class: "meter", role: "img", "aria-label": "Sales rise needed: " + C.fmtPct(r.growthPct) },
        h("div", { class: "meter-fill meter-" + r.risk.level, style: "width:" + Math.min(100, Math.max(2, r.growthPct)) + "%" })));
    }

    var stats;
    if (r.type === "sample") {
      stats = [
        stat("Total cost of the samples", money(r.detail.totalCost)),
        stat("Customers you need to win", r.feasible ? String(r.extraSales) : "More than you give out"),
        stat("Conversion needed", C.fmtPct(r.detail.requiredConversionPct, 1))
      ];
    } else {
      stats = [
        stat("Profit per sale", money(r.baseProfitPerSale) + " → " + money(r.promoProfitPerSale)),
        stat("Extra sales needed per " + pw(), r.feasible ? String(r.extraSales) : "Can't break even"),
        stat("Rise on normal sales", r.feasible ? C.fmtPct(r.growthPct) : "–")
      ];
    }
    box.appendChild(h("div", { class: "stats" }, stats));

    if (r.lines.length) box.appendChild(h("ul", { class: "points" }, r.lines.map(function (t) { return h("li", { text: t }); })));
    if (r.warnings.length) box.appendChild(h("ul", { class: "warnings" }, r.warnings.map(function (t) { return h("li", { text: "⚠️ " + t }); })));
  }

  function fillCompare(state, results) {
    clear(compareBox);
    if (state.slots.length < 2) return;
    var cmp = C.compare(results);
    var card = h("div", { class: "card" }, h("div", { class: "card-head" }, h("h3", { text: "3. Side by side" })));

    var anyReady = results.some(function (r) { return !r.error; });
    if (!anyReady) {
      card.appendChild(h("p", { class: "muted", text: "Fill in the details above and the comparison will show up here." }));
      compareBox.appendChild(card);
      return;
    }

    if (cmp.bestIndex >= 0) {
      var best = results[cmp.bestIndex];
      card.appendChild(h("div", { class: "winner", text: "🏆 Safest bet: Promo " + "ABC".charAt(cmp.bestIndex) + " (" + best.label + "). " +
        (best.extraSales === 0 ? "It doesn't need any extra sales to pay off." : "It needs the smallest jump in sales: about " + C.fmtPct(best.growthPct) + " more than usual.") }));
    } else {
      card.appendChild(h("div", { class: "hint", text: "None of these promos can make money at these prices. Try a smaller discount or check your costs." }));
    }

    var rows = results.map(function (r, i) {
      var name = "Promo " + "ABC".charAt(i);
      var cells;
      if (r.error) {
        cells = [h("td", { class: "num", text: "–" }), h("td", { class: "num", text: "–" }), h("td", { class: "num", text: "–" }), h("td", null, h("span", { class: "muted small", text: "Fill in the details" }))];
      } else {
        cells = [
          h("td", { class: "num", text: r.type === "sample" ? "–" : money(r.promoProfitPerSale) }),
          h("td", { class: "num", text: r.feasible ? String(r.extraSales) + (r.type === "sample" ? " customers" : "") : "–" }),
          h("td", { class: "num", text: r.feasible ? C.fmtPct(r.growthPct) : "–" }),
          h("td", null, h("span", { class: "badge badge-" + r.risk.level, text: r.risk.label }))
        ];
      }
      var tr = h("tr", { class: i === cmp.bestIndex ? "best" : "" },
        h("th", { scope: "row" }, h("strong", { text: name }), h("div", { class: "small muted", text: r.error ? C.PROMO_TYPES.filter(function (t) { return t.id === state.slots[i].type; })[0].label : r.label })));
      cells.forEach(function (c) { tr.appendChild(c); });
      return tr;
    });

    card.appendChild(h("div", { class: "table-wrap" }, h("table", null,
      h("thead", null, h("tr", null,
        h("th", { text: "Promo" }), h("th", { class: "num", text: "Profit per sale" }),
        h("th", { class: "num", text: "Extra sales needed" }), h("th", { class: "num", text: "Rise needed" }), h("th", { text: "Verdict" }))),
      h("tbody", null, rows))));
    compareBox.appendChild(card);
  }

  /* ============================================================
     TAB 4: Learn
     ============================================================ */

  function renderLearn() {
    var root = clear(qs("#tab-learn"));
    root.appendChild(h("h2", { class: "page-title", text: "Business basics in plain English" }));

    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Profit in 60 seconds" }),
      h("p", null, "Profit is simply what's left after you've paid for everything. ", term("profit", "Profit"), " = ", term("revenue", "sales"), " − ", term("cost", "costs"), "."),
      h("div", { class: "example-box" },
        h("p", { text: "Example: you sell 10 cupcakes at $3 each, so your sales are $30. The ingredients, boxes and stall fee cost you $18." }),
        h("p", { text: "Profit = $30 − $18 = $12. Your margin is $12 ÷ $30 = 40%, so you keep 40 cents of every $1 you sell." })),
      h("p", { class: "small muted", text: "Beginners often forget small costs like packaging or the stall fee. If it isn't tracked, it still comes out of your pocket." })));

    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Why promos can backfire" }),
      h("p", { text: "Say a cupcake sells for $3 and costs $1 to make, so each sale earns $2. You normally sell 40 a week, which is $80 profit." }),
      h("div", { class: "example-box" },
        h("p", { text: "You run 20% off. The price drops to $2.40, so each sale now earns only $1.40." }),
        h("p", { text: "To still make $80 you'd need 58 sales, which is 18 extra customers and 45% more than usual, just to end up where you started." })),
      h("p", null, "A promo only helps if it brings in enough ", term("breakevenpromo", "extra customers"), ". That's exactly what the Promo planner checks for you."),
      h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn", text: "Open the Promo planner", onclick: function () { showTab("promo", true); } }))));

    var dl = h("dl", { class: "gloss" });
    var search = h("input", { id: "gloss-search", type: "search", placeholder: "Search a word, e.g. margin", "aria-label": "Search the glossary", value: ui.glossFilter,
      oninput: function (e) { ui.glossFilter = e.target.value; fillGlossary(dl); } });
    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Glossary" }),
      h("div", { class: "field" }, search),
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
    if (!keys.length) { dl.appendChild(h("p", { class: "muted", text: "No matching words. Try a shorter search." })); return; }
    keys.forEach(function (k) {
      dl.appendChild(h("dt", { text: G[k].name }));
      dl.appendChild(h("dd", null, h("strong", { text: G[k].short + " " }), G[k].long));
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
      var isRev = e.type === "revenue";
      var info = C.catInfo(e.category);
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
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function renderSettings() {
    var root = clear(qs("#tab-settings"));
    root.appendChild(h("h2", { class: "page-title", text: "Settings" }));

    var nameIn = h("input", { id: "s-name", type: "text", maxlength: "40", placeholder: "e.g. Maya's Cupcakes", value: data.settings.businessName || "",
      oninput: function (e) { data.settings.businessName = e.target.value; persist(); updateHeader(); } });
    var curIn = h("input", { id: "s-cur", type: "text", maxlength: "4", list: "currencies", value: cur(), style: "max-width:140px",
      oninput: function (e) { data.settings.currency = e.target.value; persist(); } });
    var curList = h("datalist", { id: "currencies" }, ["$", "S$", "£", "€", "¥", "₹", "RM", "₱", "A$", "NZ$"].map(function (c) { return h("option", { value: c }); }));

    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Your business" }),
      h("div", { class: "field" }, h("label", { for: "s-name", text: "Business name" }), nameIn),
      h("div", { class: "field" }, h("label", { for: "s-cur", text: "Currency symbol" }), curIn, curList,
        h("p", { class: "hintline", text: "Shown next to every amount. Pick one from the list or type your own." })),
      h("div", { class: "field" }, h("span", { class: "label", text: "Show my results by" }), periodSeg())));

    var fileIn = h("input", { type: "file", accept: ".json,application/json", id: "restore-file", hidden: true, onchange: restoreBackup });
    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Back up and export" }),
      h("p", { text: "Your numbers are stored only in this browser. If you clear your browser data or switch devices they won't come with you, so download a backup now and then." }),
      h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn", text: "⬇️ Download backup", onclick: function () { download("profitpal-backup-" + todayStr() + ".json", S.exportJson(data), "application/json"); } }),
        h("button", { type: "button", class: "btn btn-secondary", text: "⬆️ Restore from backup", onclick: function () { fileIn.click(); } }), fileIn),
      h("p", { class: "hintline", style: "margin-top:14px", text: "Want to use Excel, Google Sheets or Power BI? Download your data as a spreadsheet file (CSV) and open it there." }),
      h("div", { class: "btn-row", style: "margin-top:6px" },
        h("button", { type: "button", class: "btn btn-secondary", disabled: !data.entries.length, text: "All entries (CSV)", onclick: function () { download("profitpal-entries-" + todayStr() + ".csv", entriesCsv(), "text/csv"); } }),
        h("button", { type: "button", class: "btn btn-secondary", disabled: !data.entries.length, text: "Summary by " + pw() + " (CSV)", onclick: function () { download("profitpal-summary-" + todayStr() + ".csv", summaryCsv(), "text/csv"); } }))));

    root.appendChild(h("div", { class: "card" },
      h("h3", { text: "Example data and reset" }),
      h("div", { class: "btn-row", style: "margin-top:0" },
        h("button", { type: "button", class: "btn btn-secondary", text: "Add example data", onclick: loadExample }),
        h("button", { type: "button", class: "btn btn-danger", text: "Delete everything", onclick: deleteAll })),
      h("p", { class: "hintline", text: "Example data is a pretend cupcake stall. It's added to your entries, so delete it entry by entry or reset everything." })));
  }

  function restoreBackup(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var restored = S.importJson(String(reader.result));
        if (!window.confirm("Replace everything currently in ProfitPal with this backup (" + restored.entries.length + " entries)?")) return;
        data = restored;
        persist(); updateHeader(); ui.draft = null;
        render(ui.tab);
        toast("Backup restored.");
      } catch (err) {
        toast("That file couldn't be read: " + err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function deleteAll() {
    if (!window.confirm("Delete ALL your sales, costs and promo plans? This can't be undone. (Tip: download a backup first.)")) return;
    data = S.emptyData();
    data.welcomed = true;
    ui.draft = null;
    persist(); updateHeader();
    showTab("add", true);
    toast("Everything deleted. Fresh start!");
  }

  /* ============================================================
     Start-up
     ============================================================ */

  function init() {
    document.body.appendChild(tipEl);
    updateHeader();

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

    var start = (window.location.hash || "").replace("#", "");
    showTab(TABS.indexOf(start) >= 0 ? start : "add");
  }

  // The script sits at the end of the page, so the screens already exist. If it's ever moved, wait for them.
  if (qs("#tab-add")) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
