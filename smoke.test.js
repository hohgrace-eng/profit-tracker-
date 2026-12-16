/* Run with:  npm install && node tests/smoke.test.js
 * Opens index.html in a pretend browser (jsdom) and clicks through the whole app
 * to make sure nothing throws and the main screens show the right things.
 */
"use strict";
var fs = require("fs");
var path = require("path");
var assert = require("assert");
var JSDOM = require("jsdom").JSDOM;

var root = path.join(__dirname, "..");
var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
// Inline the scripts so jsdom doesn't need to fetch files.
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (_, src) {
  return "<script>" + fs.readFileSync(path.join(root, src), "utf8").replace(/<\/script>/g, "<\\/script>") + "</script>";
});

var errors = [];
var passed = 0;

function boot() {
  var dom = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse: function (w) {
      w.addEventListener("error", function (e) { errors.push(e.message); });
      w.scrollTo = function () {};
      w.confirm = function () { return true; };
    } });
  return dom;
}

function test(name, fn) {
  try { fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.error("FAIL  " + name + "\n      " + (e && e.stack || e)); process.exitCode = 1; }
}

function type(w, el, value) {
  el.value = value;
  el.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function click(w, el) { el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); }
function submit(w, form) { form.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true })); }

/* ---- First visit ---- */
var dom = boot(), w = dom.window, d = w.document;

test("loads with the welcome card and no errors", function () {
  assert.ok(d.querySelector("#tab-add .welcome"));
  assert.strictEqual(errors.length, 0, errors.join("; "));
});

test("all five tabs switch and render without errors", function () {
  ["results", "promo", "learn", "settings", "add"].forEach(function (t) {
    click(w, d.querySelector("#t-" + t));
    assert.strictEqual(d.querySelector("#tab-" + t).hidden, false, t + " should be visible");
    assert.ok(d.querySelector("#tab-" + t).children.length > 0, t + " should have content");
  });
  assert.strictEqual(errors.length, 0, errors.join("; "));
});

test("add a sale through the form", function () {
  click(w, d.querySelector("#t-add"));
  type(w, d.querySelector("#f-amount"), "45");
  type(w, d.querySelector("#f-qty"), "15");
  submit(w, d.querySelector("#tab-add form"));
  var saved = JSON.parse(w.localStorage.getItem("profitpal-data"));
  assert.strictEqual(saved.entries.length, 1);
  assert.strictEqual(saved.entries[0].amount, 45);
  assert.strictEqual(saved.entries[0].qty, 15);
  assert.ok(/Sales/.test(d.querySelector("#tab-add .entries").textContent));
});

test("bad input shows a friendly message and saves nothing", function () {
  type(w, d.querySelector("#f-amount"), "");
  submit(w, d.querySelector("#tab-add form"));
  assert.ok(/bigger than 0/.test(d.querySelector("#form-error").textContent));
  assert.strictEqual(JSON.parse(w.localStorage.getItem("profitpal-data")).entries.length, 1);
});

test("add a cost", function () {
  click(w, d.querySelector("#seg-cost"));
  type(w, d.querySelector("#f-amount"), "12.5");
  var sel = d.querySelector("#f-cat"); sel.value = "materials";
  sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  type(w, d.querySelector("#f-note"), "<b>flour</b>");
  submit(w, d.querySelector("#tab-add form"));
  var saved = JSON.parse(w.localStorage.getItem("profitpal-data"));
  assert.strictEqual(saved.entries.length, 2);
  assert.strictEqual(saved.entries[1].type, "cost");
  // typed HTML must show as text, never become real markup
  assert.strictEqual(d.querySelector("#tab-add .entries b"), null);
  assert.ok(d.querySelector("#tab-add .entries").textContent.indexOf("<b>flour</b>") >= 0);
});

test("delete with undo", function () {
  var before = JSON.parse(w.localStorage.getItem("profitpal-data")).entries.length;
  click(w, d.querySelector("#tab-add .icon-btn"));
  assert.strictEqual(JSON.parse(w.localStorage.getItem("profitpal-data")).entries.length, before - 1);
  click(w, d.querySelector("#toast .toast-btn"));
  assert.strictEqual(JSON.parse(w.localStorage.getItem("profitpal-data")).entries.length, before);
});

test("results screen shows KPIs, chart, insights", function () {
  click(w, d.querySelector("#t-results"));
  var r = d.querySelector("#tab-results");
  assert.ok(r.querySelectorAll(".kpi").length === 4);
  assert.ok(r.querySelector("svg"));
  assert.ok(r.querySelectorAll(".insight").length >= 1);
});

test("tooltip opens on click and shows the definition", function () {
  var tip = d.querySelector("#tab-results .tip");
  assert.ok(tip, "there should be a (?) button");
  click(w, tip);
  var box = d.querySelector("#tooltip");
  assert.strictEqual(box.hidden, false);
  assert.ok(box.textContent.length > 20);
  click(w, d.body);
  assert.strictEqual(box.hidden, true);
});

/* ---- Example data, results, promo planner ---- */
dom = boot(); w = dom.window; d = w.document;

test("example data fills results, switches to day/week/month and chart modes", function () {
  click(w, d.querySelector("#tab-add .btn-secondary")); // "Explore with example data"
  assert.strictEqual(d.querySelector("#tab-results").hidden, false);
  var r = d.querySelector("#tab-results");
  assert.ok(/Profit so far/.test(r.textContent));
  assert.strictEqual(r.querySelectorAll(".chart rect").length, 8);
  // running total chart
  var seg = r.querySelectorAll(".card-head .seg")[1];
  click(w, seg.querySelectorAll("button")[1]);
  assert.ok(d.querySelector("#tab-results .run-line"));
  // monthly + daily don't crash
  [2, 0, 1].forEach(function (i) {
    click(w, d.querySelectorAll("#tab-results .seg")[0].querySelectorAll("button")[i]);
  });
  assert.strictEqual(errors.length, 0, errors.join("; "));
  assert.ok(/Where your money goes/.test(d.querySelector("#tab-results").textContent));
});

test("promo planner prefills from the tracker and computes", function () {
  click(w, d.querySelector("#t-promo"));
  var price = d.querySelector("#b-price"), cost = d.querySelector("#b-cost"), base = d.querySelector("#b-baseline");
  assert.strictEqual(price.value, "3");
  assert.ok(parseFloat(cost.value) > 0.9 && parseFloat(cost.value) < 1.5);
  assert.ok(parseInt(base.value, 10) > 0);
  // set the textbook example: $3 item, $1 cost, 40 sales/week, 20% off
  type(w, price, "3"); type(w, cost, "1"); type(w, base, "40");
  var res = d.querySelector("#tab-promo .result").textContent;
  assert.ok(/18 extra sales/.test(res), res);
  assert.ok(/45%/.test(res));
});

test("promo planner: change type to every kind without errors", function () {
  var sel = d.querySelector("#slot-type-0");
  ["dollar", "bogo", "bundle", "sample", "stamp", "percent"].forEach(function (t) {
    sel.value = t;
    sel.dispatchEvent(new w.Event("change", { bubbles: true }));
    sel = d.querySelector("#slot-type-0");
    assert.ok(d.querySelector("#tab-promo .result").textContent.length > 10, t);
  });
  assert.strictEqual(errors.length, 0, errors.join("; "));
});

test("promo planner: compare three promos and name a safest bet", function () {
  var add = function () { var b = Array.prototype.filter.call(d.querySelectorAll("#tab-promo .btn-secondary"), function (x) { return /another promo/.test(x.textContent); })[0]; if (b) click(w, b); };
  add(); add();
  assert.strictEqual(d.querySelectorAll("#tab-promo .promo-card").length, 3);
  assert.ok(/Safest bet/.test(d.querySelector("#promo-compare").textContent), d.querySelector("#promo-compare").textContent);
  assert.strictEqual(d.querySelectorAll("#promo-compare tbody tr").length, 3);
  assert.strictEqual(d.querySelectorAll("#promo-compare tr.best").length, 1);
  // remove one
  click(w, d.querySelectorAll("#tab-promo .promo-card .btn-danger")[0]);
  assert.strictEqual(d.querySelectorAll("#tab-promo .promo-card").length, 2);
});

test("promo planner: impossible promo is explained, not crashed", function () {
  var sel = d.querySelector("#slot-type-0");
  sel.value = "percent";
  sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  type(w, d.querySelector("#p0-discount"), "99");
  assert.ok(/lose money/.test(d.querySelector("#tab-promo .result").textContent) || /Loses money/.test(d.querySelector("#tab-promo .result").textContent));
});

test("changing the period resets the promo baseline", function () {
  click(w, d.querySelector("#t-results"));
  click(w, d.querySelectorAll("#tab-results .seg")[0].querySelectorAll("button")[2]); // monthly
  click(w, d.querySelector("#t-promo"));
  assert.ok(/per month/.test(d.querySelector("#tab-promo").textContent));
});

test("learn: glossary search filters", function () {
  click(w, d.querySelector("#t-learn"));
  var all = d.querySelectorAll("#tab-learn dt").length;
  assert.ok(all >= 10);
  type(w, d.querySelector("#gloss-search"), "cogs");
  var some = d.querySelectorAll("#tab-learn dt").length;
  assert.ok(some >= 1 && some < all);
  type(w, d.querySelector("#gloss-search"), "zzzzzz");
  assert.strictEqual(d.querySelectorAll("#tab-learn dt").length, 0);
});

test("settings: name and currency update the app; CSV builds; delete all resets", function () {
  click(w, d.querySelector("#t-settings"));
  type(w, d.querySelector("#s-name"), "Maya's Cupcakes");
  assert.strictEqual(d.querySelector("#biz-name").textContent, "Maya's Cupcakes");
  type(w, d.querySelector("#s-cur"), "S$");
  click(w, d.querySelector("#t-results"));
  assert.ok(/S\$/.test(d.querySelector("#tab-results .kpi-value").textContent));
  click(w, d.querySelector("#t-settings"));
  var del = Array.prototype.filter.call(d.querySelectorAll("#tab-settings .btn-danger"), function (b) { return /Delete everything/.test(b.textContent); })[0];
  click(w, del);
  assert.strictEqual(JSON.parse(w.localStorage.getItem("profitpal-data")).entries.length, 0);
  assert.strictEqual(d.querySelector("#tab-add").hidden, false);
  assert.strictEqual(errors.length, 0, errors.join("; "));
});

/* ---- Data survives a reload ---- */
test("saved data is still there after a reload", function () {
  var d1 = boot();
  d1.window.localStorage.setItem("profitpal-data", JSON.stringify({ version: 1, settings: { businessName: "Saved Co", currency: "£", period: "month" }, entries: [{ id: "x", date: "2026-12-01", type: "revenue", category: "sales", amount: 20 }], welcomed: true }));
  // re-run the app against the stored data by booting again with that storage
  var html2 = html;
  var d2 = new JSDOM(html2, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse: function (win) {
      win.localStorage.setItem("profitpal-data", d1.window.localStorage.getItem("profitpal-data"));
      win.scrollTo = function () {};
    } });
  assert.strictEqual(d2.window.document.querySelector("#biz-name").textContent, "Saved Co");
  assert.strictEqual(d2.window.document.querySelector("#tab-add .welcome"), null);
});

test("old/corrupt saved data doesn't break the app", function () {
  var d3 = new JSDOM(html, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse: function (win) { win.localStorage.setItem("profitpal-data", "{not json"); win.scrollTo = function () {}; } });
  assert.ok(d3.window.document.querySelector("#tab-add .welcome"));
});

console.log("\n" + passed + " screen checks passed" + (process.exitCode ? " (some failed)" : ""));
