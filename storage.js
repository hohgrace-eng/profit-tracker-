/* storage.js
 * Saves everything in the browser (localStorage). Nothing is uploaded anywhere.
 * DATA_VERSION lets you add new fields later without breaking old saved data:
 * bump the number and add a step to migrate().
 */
(function (root) {
  "use strict";

  var KEY = "profitpal-data";
  var DATA_VERSION = 5;

  function emptyData() {
    return {
      version: DATA_VERSION,
      settings: { businessName: "", businessType: "", stage: "launch", currency: "$", period: "week" },
      // {id, date:"YYYY-MM-DD", type:"revenue"|"cost", category, amount, qty (optional), note}
      entries: [],
      // Promo planner state: {basics:{price,cost,baseline}, slots:[{type, params}]}. null until first used.
      promo: null,
      // Stock: {id, name, kind:"sale" (sold to customers) or "supply" (overheads such as packaging, never "out of stock"), qty, low (warn at or below this), max (what "full" looks like), cost (optional, each), expires (optional "YYYY-MM-DD"), expired (last auto-removal: {qty, date} or null)}
      stock: [],
      // Optional profit goal: {amount, date:"YYYY-MM-DD"} or null
      goal: null,
      // Menu / classes / services (what the business offers):
      // {id, name, price, cost (optional), note, pick (seller's choice), capacity, enrolled, repeat:"once"|"weekly"|"biweekly"|"monthly", days:[0-6, Sunday = 0], date:"YYYY-MM-DD" or "", start:"HH:MM" or "", end:"HH:MM" or ""}
      menu: [],
      welcomed: false
    };
  }

  // Upgrade old saved data to the newest shape. Add new steps here later.
  function migrate(data) {
    if (!data || typeof data !== "object") return emptyData();
    var base = emptyData();
    data.settings = Object.assign({}, base.settings, data.settings || {});
    data.entries = Array.isArray(data.entries) ? data.entries : [];
    data.promo = data.promo && typeof data.promo === "object" && Array.isArray(data.promo.slots) ? data.promo : null;
    data.welcomed = !!data.welcomed;
    data.stock = (Array.isArray(data.stock) ? data.stock : []).filter(function (it) { return it && typeof it === "object" && typeof it.name === "string"; }).map(function (it) {
      function n(v) { var x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; }
      var qty = Math.floor(n(it.qty)), low = Math.floor(n(it.low));
      return { id: typeof it.id === "string" && it.id ? it.id : newId(), name: it.name.slice(0, 40), kind: it.kind === "supply" ? "supply" : "sale", qty: qty, low: low,
        max: Math.max(Math.floor(n(it.max)), qty, low, 1), cost: n(it.cost),
        expires: typeof it.expires === "string" && /^\d{4}-\d{2}-\d{2}$/.test(it.expires) ? it.expires : "",
        expired: it.expired && typeof it.expired === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(it.expired.date)) && Math.floor(n(it.expired.qty)) > 0
          ? { qty: Math.floor(n(it.expired.qty)), date: it.expired.date } : null };
    });
    var DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
    data.menu = (Array.isArray(data.menu) ? data.menu : []).filter(function (it) { return it && typeof it === "object" && typeof it.name === "string" && it.name.trim(); }).map(function (it) {
      function n(v) { var x = parseFloat(v); return isFinite(x) && x > 0 ? x : 0; }
      var capacity = Math.max(1, Math.floor(n(it.capacity)) || 1);
      var days = (Array.isArray(it.days) ? it.days : []).map(Number).filter(function (d, i, a) { return d >= 0 && d <= 6 && d === Math.floor(d) && a.indexOf(d) === i; }).sort();
      return { id: typeof it.id === "string" && it.id ? it.id : newId(), name: it.name.trim().slice(0, 40), price: n(it.price), cost: n(it.cost),
        note: typeof it.note === "string" ? it.note.slice(0, 80) : "", pick: it.pick === true,
        capacity: capacity, enrolled: Math.min(capacity, Math.floor(n(it.enrolled))),
        repeat: ["once", "weekly", "biweekly", "monthly"].indexOf(it.repeat) >= 0 ? it.repeat : "once",
        days: days, date: typeof it.date === "string" && DATE.test(it.date) ? it.date : "",
        start: typeof it.start === "string" && TIME.test(it.start) ? it.start : "", end: typeof it.end === "string" && TIME.test(it.end) ? it.end : "" };
    });
    var g = data.goal;
    data.goal = g && typeof g === "object" && parseFloat(g.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(g.date))
      ? { amount: parseFloat(g.amount), date: g.date } : null;
    // Example for the future:
    // if (data.version < 2) { ...add new fields...; data.version = 2; }
    data.version = DATA_VERSION;
    return data;
  }

  function load() {
    try {
      var raw = root.localStorage.getItem(KEY);
      if (!raw) return emptyData();
      return migrate(JSON.parse(raw));
    } catch (e) {
      return emptyData();
    }
  }

  function save(data) {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function exportJson(data) {
    return JSON.stringify(data, null, 2);
  }

  function importJson(text) {
    var parsed = JSON.parse(text); // throws if not valid JSON
    if (!parsed || !Array.isArray(parsed.entries)) {
      throw new Error("This doesn't look like a ProfitPal backup file.");
    }
    return migrate(parsed);
  }

  function addDaysUtc(dateStr, days) {
    var p = dateStr.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + days));
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  // Eight weeks of a made-up cupcake stall, ending on endDate. Lets students explore before entering their own numbers.
  function exampleEntries(endDate) {
    var salesPerWeek = [20, 28, 23, 37, 32, 43, 40, 50];
    var marketing = { 2: 15, 5: 20 };
    var out = [];
    salesPerWeek.forEach(function (qty, i) {
      var date = addDaysUtc(endDate, -7 * (salesPerWeek.length - 1 - i));
      function add(type, category, amount, q, note) {
        var e = { id: newId() + i + category + type, date: date, type: type, category: category, amount: amount, note: note || "" };
        if (q) e.qty = q;
        out.push(e);
      }
      add("revenue", "sales", qty * 3, qty, "Cupcake sales");
      add("cost", "materials", Math.round(qty * 1.0 * 100) / 100, 0, "Flour, sugar, butter");
      add("cost", "packaging", Math.round(qty * 0.2 * 100) / 100, 0, "Boxes and bags");
      add("cost", "fees", 10, 0, "Stall fee");
      if (marketing[i]) add("cost", "marketing", marketing[i], 0, "Posters and social ads");
      if (i === 0) add("cost", "equipment", 40, 0, "Oven trays and a cash box");
    });
    return out;
  }

  // A few made-up items for the example cupcake stall.
  function exampleStock() {
    return [
      { id: newId() + "s1", name: "Vanilla cupcakes", kind: "sale", qty: 24, low: 8, max: 36, cost: 1.2 },
      { id: newId() + "s2", name: "Chocolate cupcakes", kind: "sale", qty: 6, low: 8, max: 36, cost: 1.4 },
      { id: newId() + "s3", name: "Gift boxes", kind: "sale", qty: 0, low: 3, max: 12, cost: 0.8 },
      { id: newId() + "s4", name: "Paper cups", kind: "supply", qty: 0, low: 20, max: 100, cost: 0.1 }
    ];
  }

  var api = {
    KEY: KEY, DATA_VERSION: DATA_VERSION,
    emptyData: emptyData, migrate: migrate, load: load, save: save,
    newId: newId, exportJson: exportJson, importJson: importJson, exampleEntries: exampleEntries, exampleStock: exampleStock
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPStorage = api;
})(typeof window !== "undefined" ? window : globalThis);
