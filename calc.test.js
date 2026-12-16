/* Run with:  node tests/calc.test.js
 * Checks the maths against hand-worked examples. No libraries needed.
 */
"use strict";
var assert = require("assert");
var C = require("../js/calc.js");
var S = require("../js/storage.js");

var passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.error("FAIL  " + name + "\n      " + e.message); process.exitCode = 1; }
}
function near(a, b, eps) { assert.ok(Math.abs(a - b) <= (eps || 1e-6), a + " is not close to " + b); }

// A cupcake: sells for $3, costs $1, normally 40 sales a week.
var basics = { price: 3, cost: 1, baseline: 40, period: "week", currency: "$" };

console.log("Formatting");
test("money", function () {
  assert.strictEqual(C.fmtMoney(12.5), "$12.50");
  assert.strictEqual(C.fmtMoney(12), "$12");
  assert.strictEqual(C.fmtMoney(1240.4), "$1,240");
  assert.strictEqual(C.fmtMoney(-5), "-$5");
  assert.strictEqual(C.fmtMoney(-0.001), "$0");
});

console.log("Tracker maths");
var entries = [
  { date: "2026-12-07", type: "revenue", category: "sales", amount: 100, qty: 25 },
  { date: "2026-12-08", type: "cost", category: "materials", amount: 30 },
  { date: "2026-12-09", type: "cost", category: "fees", amount: 20 },
  { date: "2026-12-21", type: "revenue", category: "sales", amount: 200, qty: 50 },
  { date: "2026-12-22", type: "cost", category: "packaging", amount: 10 }
];
test("summarise", function () {
  var s = C.summarise(entries);
  assert.strictEqual(s.revenue, 300);
  assert.strictEqual(s.costs, 60);
  assert.strictEqual(s.profit, 240);
  assert.strictEqual(s.variableCosts, 40);
  assert.strictEqual(s.fixedCosts, 20);
  near(s.margin, 80);
});
test("weekly grouping fills the empty week in between", function () {
  var g = C.groupByPeriod(entries, "week");
  assert.strictEqual(g.length, 3);            // 7 Dec, 14 Dec (empty), 21 Dec
  assert.strictEqual(g[0].key, "2026-12-07");
  assert.strictEqual(g[1].revenue, 0);
  assert.strictEqual(g[2].profit, 190);
});
test("weeks start on Monday (a Sunday belongs to the week before)", function () {
  assert.strictEqual(C.periodStart("2026-12-13", "week"), "2026-12-07");
  assert.strictEqual(C.periodStart("2026-12-14", "week"), "2026-12-14");
});
test("monthly and daily grouping", function () {
  assert.strictEqual(C.groupByPeriod(entries, "month").length, 1);
  assert.strictEqual(C.groupByPeriod(entries, "day").length, 16);
});
test("cost categories sorted and sum to 100%", function () {
  var cats = C.costByCategory(entries);
  assert.strictEqual(cats[0].id, "materials");
  near(cats.reduce(function (s, c) { return s + c.pct; }, 0), 100);
});
test("break-even info", function () {
  var be = C.breakEvenInfo(entries, "week");
  // variable costs 40 of 300 revenue -> keep 86.67 cents per dollar; fixed 20 over 3 weeks
  near(be.keepPerDollar, 1 - 40 / 300);
  near(be.neededPerPeriod, (20 / 3) / (1 - 40 / 300));
  assert.strictEqual(be.shortfallToDate, 0);
});
test("break-even shortfall when making a loss", function () {
  var loss = [
    { date: "2026-12-07", type: "revenue", category: "sales", amount: 50 },
    { date: "2026-12-07", type: "cost", category: "materials", amount: 25 },
    { date: "2026-12-07", type: "cost", category: "equipment", amount: 125 }
  ];
  var be = C.breakEvenInfo(loss, "week");
  // keep 50c per $1; spent 150, earned 50 -> 100 short -> need $200 more sales
  near(be.shortfallToDate, 200);
});
test("insights never crash and mention the biggest cost", function () {
  var ins = C.insights(entries, { currency: "$", period: "week" });
  assert.ok(ins.length >= 3);
  assert.ok(ins.some(function (i) { return /biggest cost/.test(i.text); }));
  assert.strictEqual(C.insights([], {}).length, 1);
});
test("insights: costs only, no sales", function () {
  var ins = C.insights([{ date: "2026-12-07", type: "cost", category: "fees", amount: 20 }], { currency: "$", period: "week" });
  assert.ok(ins[0].kind === "warn");
});
test("suggestFromTracker uses quantities", function () {
  var s = C.suggestFromTracker(entries, "week");
  near(s.price, 4);       // 300 revenue / 75 items
  near(s.unitCost, 40 / 75, 0.01);
  assert.strictEqual(s.baseline, 25); // 75 items / 3 weeks
  var none = C.suggestFromTracker([{ date: "2026-12-07", type: "revenue", category: "sales", amount: 10 }], "week");
  assert.strictEqual(none.price, null);
});

console.log("Promo maths");
test("20% off: hand-worked", function () {
  // new price 2.40, profit/sale 1.40 vs 2.00. Need 40*2/1.4 = 57.14 -> 58 sales -> 18 extra.
  var r = C.calcPromo("percent", basics, { discount: 20 });
  near(r.promoProfitPerSale, 1.4);
  assert.strictEqual(r.neededSales, 58);
  assert.strictEqual(r.extraSales, 18);
  near(r.growthPct, 45);
  assert.strictEqual(r.risk.level, "stretch");
  assert.ok(r.warnings.length >= 1);
});
test("promo that actually breaks even earns the same profit", function () {
  var r = C.calcPromo("percent", basics, { discount: 20 });
  var profitNow = 40 * 2;
  var profitPromo = r.neededSales * r.promoProfitPerSale;
  assert.ok(profitPromo >= profitNow - 1e-9, "promo profit " + profitPromo + " should be >= " + profitNow);
  assert.ok((r.neededSales - 1) * r.promoProfitPerSale < profitNow, "one fewer sale should fall short");
});
test("67% off sells below cost -> infeasible", function () {
  var r = C.calcPromo("percent", basics, { discount: 67 });
  assert.strictEqual(r.feasible, false);
  assert.strictEqual(r.risk.level, "loss");
});
test("exactly at cost is infeasible, 100% off too", function () {
  assert.strictEqual(C.calcPromo("dollar", basics, { discount: 2 }).feasible, false);
  assert.strictEqual(C.calcPromo("percent", basics, { discount: 100 }).feasible, false);
});
test("dollar discount: $0.50 off", function () {
  // profit/sale 1.5, need 80/1.5 = 53.33 -> 54 -> 14 extra
  var r = C.calcPromo("dollar", basics, { discount: 0.5 });
  assert.strictEqual(r.neededSales, 54);
  assert.strictEqual(r.extraSales, 14);
});
test("set-up cost raises the target", function () {
  // (40*2 + 30)/1.5 = 73.33 -> 74 -> 34 extra
  var r = C.calcPromo("dollar", basics, { discount: 0.5, fixed: 30 });
  assert.strictEqual(r.extraSales, 34);
});
test("buy 1 get 1 free", function () {
  // deal profit 3 - 2 = 1, baseline 2/customer: need 80 deals -> 40 extra, +100%
  var r = C.calcPromo("bogo", basics, { buy: 1, free: 1 });
  near(r.promoProfitPerSale, 1);
  assert.strictEqual(r.neededSales, 80);
  assert.strictEqual(r.extraSales, 40);
  assert.strictEqual(r.risk.level, "risky");
});
test("buy 2 get 1 free", function () {
  // deal = 6 - 3 = 3; baseline = 2*2 = 4 per customer: 40*4/3 = 53.33 -> 54 -> 14 extra
  var r = C.calcPromo("bogo", basics, { buy: 2, free: 1 });
  assert.strictEqual(r.neededSales, 54);
});
test("bogo that gives away more than it earns", function () {
  // buy 1 get 3 free at cost 1: 3 - 4 = -1
  assert.strictEqual(C.calcPromo("bogo", basics, { buy: 1, free: 3 }).feasible, false);
});
test("bundle: coffee + muffin", function () {
  // main 3/1, add-on muffin price 2 cost 0.5, bundle 4: profit 4 - 1.5 = 2.5 > 2 -> no extra needed
  var r = C.calcPromo("bundle", basics, { bundlePrice: 4, addons: [{ price: 2, cost: 0.5 }] });
  near(r.promoProfitPerSale, 2.5);
  assert.strictEqual(r.extraSales, 0);
  near(r.detail.saving, 1);
});
test("bundle that needs extra customers", function () {
  // bundle 3.5 -> profit 2.0 ... equals baseline: 0 extra. bundle 3 -> profit 1.5: 80/1.5=53.33 -> 54 -> 14
  var r = C.calcPromo("bundle", basics, { bundlePrice: 3, addons: [{ price: 2, cost: 0.5 }] });
  assert.strictEqual(r.extraSales, 14);
  assert.ok(r.warnings.length >= 1);
});
test("bundle with no add-ons is an error", function () {
  assert.ok(C.calcPromo("bundle", basics, { bundlePrice: 4, addons: [] }).error);
});
test("free samples", function () {
  // 100 samples at cost 1 = 100; each customer earns 2 over 2 purchases = 4 -> need 25 customers = 25%
  var r = C.calcPromo("sample", basics, { samples: 100, conversion: 10, repeat: 2 });
  assert.strictEqual(r.extraSales, 25);
  near(r.detail.requiredConversionPct, 25);
  // expected: 10 customers * 4 - 100 = -60
  near(r.detail.expectedProfit, -60);
});
test("free samples that can never pay back", function () {
  // 100 samples cost 100, a customer earns 2 once -> 50 needed of 100... make it impossible with big set-up
  var r = C.calcPromo("sample", basics, { samples: 10, conversion: 10, repeat: 1, fixed: 100 });
  assert.strictEqual(r.feasible, false);
});
test("samples don't need a baseline", function () {
  var b = { price: 3, cost: 1, baseline: 0 };
  assert.ok(!C.calcPromo("sample", b, { samples: 50, conversion: 10, repeat: 1 }).error);
  assert.ok(C.calcPromo("percent", b, { discount: 10 }).error);
});
test("stamp card", function () {
  // buy 5 get 1 free: reward costs 1 -> 0.2 per purchase. m2 = 1.8. members = 20 (50%).
  // E = (20*2)/1.8 - 20 = 2.22 -> 3
  var r = C.calcPromo("stamp", basics, { stamps: 5, share: 50 });
  near(r.promoProfitPerSale, 1.8);
  assert.strictEqual(r.extraSales, 3);
  // The needed uplift matches the closed form C / (n*m - C) = 1 / (10 - 1) = 11.1%
  near(r.detail.upliftPct, (100 * 1) / (5 * 2 - 1), 1e-6);
});
test("stamp card that costs more than it earns", function () {
  // buy 2 get 1 free where item margin is tiny
  var b = { price: 1.2, cost: 1, baseline: 40 };
  assert.strictEqual(C.calcPromo("stamp", b, { stamps: 2, share: 50 }).feasible, false);
});
test("bad inputs give friendly errors, not crashes", function () {
  assert.ok(C.calcPromo("percent", basics, { discount: 0 }).error);
  assert.ok(C.calcPromo("percent", { price: 0, cost: 0, baseline: 10 }, { discount: 10 }).error);
  assert.ok(C.calcPromo("percent", { price: 2, cost: 3, baseline: 10 }, { discount: 10 }).error);
  assert.ok(C.calcPromo("percent", {}, {}).error);
  assert.ok(C.calcPromo("nope", basics, {}).error);
  assert.ok(C.calcPromo("stamp", basics, { stamps: 5, share: 0 }).error);
});
test("compare picks the promo needing the smallest sales rise", function () {
  var a = C.calcPromo("percent", basics, { discount: 20 });  // +45%
  var b = C.calcPromo("bogo", basics, { buy: 1, free: 1 });  // +100%
  var c = C.calcPromo("percent", basics, { discount: 10 });  // smaller
  var cmp = C.compare([a, b, c]);
  assert.strictEqual(cmp.bestIndex, 2);
  assert.deepStrictEqual(cmp.order, [2, 0, 1]);
  var bad = C.calcPromo("percent", basics, { discount: 90 });
  assert.strictEqual(C.compare([bad]).bestIndex, -1);
  assert.strictEqual(C.compare([a, bad, { error: "x" }]).bestIndex, 0);
});

console.log("Storage");
test("migrate fills in missing fields", function () {
  var d = S.migrate({ entries: [{ id: "1" }] });
  assert.strictEqual(d.settings.period, "week");
  assert.strictEqual(d.version, S.DATA_VERSION);
});
test("export then import round-trips", function () {
  var d = S.emptyData();
  d.entries = S.exampleEntries("2026-12-16");
  var back = S.importJson(S.exportJson(d));
  assert.strictEqual(back.entries.length, d.entries.length);
  assert.throws(function () { S.importJson("not json"); });
  assert.throws(function () { S.importJson('{"hello":1}'); });
});
test("example data tells a sensible story", function () {
  var ex = S.exampleEntries("2026-12-16");
  var s = C.summarise(ex);
  assert.ok(s.revenue > 0 && s.costs > 0);
  assert.strictEqual(C.groupByPeriod(ex, "week").length, 8);
  var sug = C.suggestFromTracker(ex, "week");
  near(sug.price, 3);
  near(sug.unitCost, 1.2, 0.01);
});

console.log("\n" + passed + " checks passed" + (process.exitCode ? " (some failed)" : ""));
