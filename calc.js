/* calc.js
 * All the maths lives here, with no buttons or screens, so it is easy to test
 * and easy to change. app.js just calls these functions and shows the results.
 *
 * An "entry" looks like:
 *   { id, date: "2026-12-16", type: "revenue" | "cost",
 *     category: "materials", amount: 12.5, qty: 4 (optional, revenue only), note: "" }
 */
(function (root) {
  "use strict";

  /* ---------- Categories ---------- */

  // kind: "variable" = grows with every sale (this is COGS), "fixed" = doesn't.
  var COST_CATEGORIES = [
    { id: "materials", label: "Ingredients and materials", kind: "variable" },
    { id: "packaging", label: "Packaging", kind: "variable" },
    { id: "marketing", label: "Marketing and advertising", kind: "fixed" },
    { id: "fees", label: "Fees, rent and subscriptions", kind: "fixed" },
    { id: "equipment", label: "Equipment and tools", kind: "fixed" },
    { id: "other", label: "Other", kind: "fixed" }
  ];

  // Lets a business type rename the categories (e.g. "Flowers & stems"). ids and kinds stay the same.
  function setCategoryLabels(map) {
    COST_CATEGORIES.forEach(function (c) {
      if (!c.defaultLabel) c.defaultLabel = c.label;
      c.label = (map && map[c.id]) || c.defaultLabel;
    });
  }

  function catInfo(id) {
    for (var i = 0; i < COST_CATEGORIES.length; i++) {
      if (COST_CATEGORIES[i].id === id) return COST_CATEGORIES[i];
    }
    return { id: "other", label: "Other", kind: "fixed" };
  }

  /* ---------- Small helpers ---------- */

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function addCommas(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fmtInt(n) {
    return addCommas(String(Math.round(Math.abs(n)))) ;
  }

  // 12.5 -> "$12.50", 12 -> "$12", 1240.4 -> "$1,240", -5 -> "-$5"
  function fmtMoney(n, cur) {
    cur = cur === undefined ? "$" : cur;
    if (!isFinite(n)) return cur + "0";
    var abs = Math.abs(n), body;
    if (abs >= 100) body = fmtInt(abs);
    else {
      body = abs.toFixed(2);
      if (/\.00$/.test(body)) body = body.slice(0, -3);
    }
    var isZero = /^0(\.0+)?$/.test(body);
    return (n < 0 && !isZero ? "-" : "") + cur + body;
  }

  function fmtPct(n, decimals) {
    if (n === null || n === undefined || !isFinite(n)) return "–";
    var d = decimals || 0;
    var f = Math.pow(10, d);
    return String(Math.round(n * f) / f) + "%";
  }

  function plural(n, word) { return n === 1 ? word : word + "s"; }

  function periodWord(period) {
    return period === "day" ? "day" : period === "month" ? "month" : "week";
  }

  /* ---------- Dates (done in UTC so time zones can't shift a day) ---------- */

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function validDate(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); }

  function parseDate(s) {
    var p = s.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }

  function fmtDate(d) {
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function addDays(dateStr, days) {
    var d = parseDate(dateStr);
    d.setUTCDate(d.getUTCDate() + days);
    return fmtDate(d);
  }

  // First day of the day/week(Mon)/month that this date falls in.
  function periodStart(dateStr, period) {
    var d = parseDate(dateStr);
    if (period === "day") return fmtDate(d);
    if (period === "week") {
      var dow = (d.getUTCDay() + 6) % 7; // Monday = 0
      d.setUTCDate(d.getUTCDate() - dow);
      return fmtDate(d);
    }
    d.setUTCDate(1);
    return fmtDate(d);
  }

  function nextPeriod(startStr, period) {
    var d = parseDate(startStr);
    if (period === "day") d.setUTCDate(d.getUTCDate() + 1);
    else if (period === "week") d.setUTCDate(d.getUTCDate() + 7);
    else d.setUTCMonth(d.getUTCMonth() + 1);
    return fmtDate(d);
  }

  function periodLabel(startStr, period) {
    var d = parseDate(startStr);
    var day = d.getUTCDate(), mon = MONTHS[d.getUTCMonth()];
    if (period === "day") return day + " " + mon;
    if (period === "week") return "Wk of " + day + " " + mon;
    return mon + " " + d.getUTCFullYear();
  }

  /* ---------- Totals ---------- */

  function validEntries(entries) {
    return (entries || []).filter(function (e) {
      return e && validDate(e.date) && (e.type === "revenue" || e.type === "cost") && isFinite(parseFloat(e.amount));
    });
  }

  function summarise(entries) {
    var s = { revenue: 0, costs: 0, variableCosts: 0, fixedCosts: 0, profit: 0, margin: null };
    validEntries(entries).forEach(function (e) {
      var amt = num(e.amount);
      if (e.type === "revenue") s.revenue += amt;
      else {
        s.costs += amt;
        if (catInfo(e.category).kind === "variable") s.variableCosts += amt;
        else s.fixedCosts += amt;
      }
    });
    s.profit = s.revenue - s.costs;
    s.margin = s.revenue > 0 ? (s.profit / s.revenue) * 100 : null;
    return s;
  }

  // One row per day/week/month, including empty ones in between, oldest first.
  function groupByPeriod(entries, period) {
    var list = validEntries(entries);
    if (!list.length) return [];
    var map = {}, minKey = null, maxKey = null;
    list.forEach(function (e) {
      var key = periodStart(e.date, period);
      if (!map[key]) map[key] = { key: key, label: periodLabel(key, period), revenue: 0, cost: 0, profit: 0 };
      var amt = num(e.amount);
      if (e.type === "revenue") map[key].revenue += amt; else map[key].cost += amt;
      if (minKey === null || key < minKey) minKey = key;
      if (maxKey === null || key > maxKey) maxKey = key;
    });
    var out = [], key = minKey, guard = 0;
    while (key <= maxKey && guard < 5000) {
      var row = map[key] || { key: key, label: periodLabel(key, period), revenue: 0, cost: 0, profit: 0 };
      row.profit = row.revenue - row.cost;
      out.push(row);
      key = nextPeriod(key, period);
      guard++;
    }
    return out;
  }

  function costByCategory(entries) {
    var totals = {}, all = 0;
    validEntries(entries).forEach(function (e) {
      if (e.type !== "cost") return;
      var info = catInfo(e.category);
      totals[info.id] = (totals[info.id] || 0) + num(e.amount);
      all += num(e.amount);
    });
    var out = Object.keys(totals).map(function (id) {
      var info = catInfo(id);
      return { id: id, label: info.label, kind: info.kind, amount: totals[id], pct: all > 0 ? (totals[id] / all) * 100 : 0 };
    });
    out.sort(function (a, b) { return b.amount - a.amount; });
    return out.filter(function (c) { return c.amount > 0; });
  }

  /* ---------- Break-even from the tracker ---------- */

  function breakEvenInfo(entries, period) {
    var s = summarise(entries);
    var groups = groupByPeriod(entries, period);
    var n = Math.max(1, groups.length);
    if (s.revenue <= 0) return { known: false, reason: "no-sales" };
    var cr = 1 - s.variableCosts / s.revenue; // share of each sale left after making the item
    if (cr <= 0) return { known: true, possible: false };
    return {
      known: true,
      possible: true,
      keepPerDollar: cr,
      neededPerPeriod: (s.fixedCosts / n) / cr,
      avgPerPeriod: s.revenue / n,
      shortfallToDate: Math.max(0, (s.costs - s.revenue) / cr)
    };
  }

  function kpis(entries, period) {
    var s = summarise(entries);
    var groups = groupByPeriod(entries, period);
    var n = groups.length;
    var best = null;
    groups.forEach(function (g) { if (!best || g.profit > best.profit) best = g; });
    return {
      revenue: s.revenue, costs: s.costs, profit: s.profit, margin: s.margin,
      cogs: s.variableCosts, fixedCosts: s.fixedCosts,
      periods: n,
      avgRevenue: n ? s.revenue / n : 0,
      avgProfit: n ? s.profit / n : 0,
      best: best,
      breakEven: breakEvenInfo(entries, period)
    };
  }

  /* ---------- Prefill suggestions for the promo planner ---------- */

  // Needs revenue entries to have a quantity ("items sold") to work out prices.
  function suggestFromTracker(entries, period) {
    var list = validEntries(entries);
    var qty = 0, revWithQty = 0, revAll = 0, variable = 0;
    list.forEach(function (e) {
      if (e.type === "revenue") {
        revAll += num(e.amount);
        if (num(e.qty) > 0) { qty += num(e.qty); revWithQty += num(e.amount); }
      } else if (catInfo(e.category).kind === "variable") {
        variable += num(e.amount);
      }
    });
    if (qty <= 0) return { price: null, unitCost: null, baseline: null };
    var n = Math.max(1, groupByPeriod(list, period).length);
    var round2 = function (x) { return Math.round(x * 100) / 100; };
    var coverage = revAll > 0 ? revWithQty / revAll : 0;
    return {
      price: round2(revWithQty / qty),
      unitCost: coverage >= 0.8 && variable > 0 ? round2(variable / qty) : null,
      baseline: Math.max(1, Math.round(qty / n))
    };
  }

  /* ---------- Promo calculators ---------- */

  function riskFromGrowth(g, feasible) {
    if (!feasible) return { level: "loss", label: "Loses money" };
    if (g === null || g === undefined) return { level: "ok", label: "Check your sales figures" };
    if (g <= 0.0001) return { level: "easy", label: "Low risk" };
    if (g <= 10) return { level: "easy", label: "Low risk" };
    if (g <= 30) return { level: "ok", label: "Moderate risk" };
    if (g <= 75) return { level: "stretch", label: "High risk" };
    return { level: "risky", label: "Very high risk" };
  }

  function normaliseBasics(b) {
    b = b || {};
    return {
      price: num(b.price),
      cost: num(b.cost),
      baseline: num(b.baseline),
      period: b.period || "week",
      cur: b.currency === undefined ? "$" : b.currency
    };
  }

  function errorResult(type, msg) {
    return { type: type, error: msg };
  }

  function checkBasics(b, needBaseline) {
    if (b.price <= 0) return "Enter the normal price you charge for one item.";
    if (b.cost < 0) return "Cost per item can't be negative.";
    if (b.price <= b.cost) return "Your normal price needs to be higher than your cost per item before a promo makes sense. Right now every sale already loses money.";
    if (needBaseline && b.baseline <= 0) return "Enter roughly how many sales you normally make (a rough guess is fine) so we can judge the promo fairly.";
    return null;
  }

  // Sales needed so that promo profit matches what you'd earn without it.
  function salesToMatch(baseline, baseProfitPerSale, promoProfitPerSale, setupCost) {
    return (baseline * baseProfitPerSale + setupCost) / promoProfitPerSale;
  }

  function buildResult(o) {
    var b = o.b;
    var extra = o.feasible ? Math.max(0, Math.ceil(o.neededSales - o.baseline - 1e-9)) : null;
    var growth = o.feasible && o.baseline > 0 ? (extra / o.baseline) * 100 : null;
    return {
      type: o.type,
      label: o.label,
      error: null,
      feasible: o.feasible,
      baselineSales: o.baseline,
      baseProfitPerSale: o.baseProfit,
      promoProfitPerSale: o.promoProfit,
      neededSales: o.feasible ? Math.ceil(o.neededSales - 1e-9) : null,
      extraSales: extra,
      growthPct: growth,
      rankScore: o.feasible ? (growth === null ? 0 : growth) : Infinity,
      risk: riskFromGrowth(growth, o.feasible),
      headline: o.headline,
      lines: o.lines || [],
      warnings: o.warnings || [],
      detail: o.detail || {},
      // Straight line for the live chart: profit change vs. doing nothing = intercept + slope * extraSales
      line: o.line || null
    };
  }

  // Extra sales at which a promo line crosses zero (null if it never does).
  function breakEvenX(line) {
    if (!line || !(line.slope > 0)) return null;
    return Math.max(0, -line.intercept / line.slope);
  }

  // Percentage or dollar discount, and the shared maths for any "cheaper price".
  function discountResult(b, type, newPrice, label, setup) {
    var m = b.price - b.cost;
    var m2 = newPrice - b.cost;
    var pw = periodWord(b.period);
    var feasible = m2 > 0;
    var needed = feasible ? salesToMatch(b.baseline, m, m2, setup) : null;
    var extra = feasible ? Math.max(0, Math.ceil(needed - b.baseline - 1e-9)) : null;
    var lines = [], warnings = [], headline;

    if (!feasible) {
      headline = "At this price every sale loses money, so extra customers won't help.";
      lines.push("Each sale would earn " + fmtMoney(m2, b.cur) + " after costs. Your cost per item is " + fmtMoney(b.cost, b.cur) + ".");
    } else {
      var growth = b.baseline > 0 ? (extra / b.baseline) * 100 : 0;
      headline = extra === 0
        ? "No extra sales needed. This promotion doesn't reduce your profit."
        : "You need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to match your current profit.";
      lines.push("Profit per sale falls from " + fmtMoney(m, b.cur) + " to " + fmtMoney(m2, b.cur) + ".");
      lines.push("Break-even is " + Math.ceil(needed - 1e-9) + " sales per " + pw + ", compared with your usual " + b.baseline + ".");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs, such as posters or ads.");
      var leak = b.baseline * (m - m2);
      if (leak > 0) warnings.push("Regular customers will use the offer too. This costs about " + fmtMoney(leak, b.cur) + " per " + pw + " on sales you would have made anyway.");
      if (m2 < m * 0.5) warnings.push("Profit per sale falls by more than half, so this offer will be hard to recover.");
    }

    return buildResult({
      type: type, label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: m2, neededSales: needed, headline: headline,
      lines: lines, warnings: warnings, detail: { newPrice: newPrice },
      line: { slope: m2, intercept: b.baseline * (m2 - m) - setup }
    });
  }

  function calcDiscount(b, p, isPercent) {
    var type = isPercent ? "percent" : "dollar";
    var d = num(p.discount);
    var setup = Math.max(0, num(p.fixed));
    if (d <= 0) return errorResult(type, isPercent ? "Enter a discount above 0%." : "Enter a discount above " + b.cur + "0.");
    var newPrice, label;
    if (isPercent) {
      d = clamp(d, 0, 100);
      newPrice = b.price * (1 - d / 100);
      label = fmtPct(d, d % 1 ? 1 : 0) + " off";
    } else {
      newPrice = Math.max(0, b.price - d);
      label = fmtMoney(d, b.cur) + " off";
    }
    return discountResult(b, type, newPrice, label, setup);
  }

  // Buy X, get Y free. A "sale" = one customer buying X and receiving Y free.
  function calcBogo(b, p) {
    var X = Math.max(1, Math.round(num(p.buy) || 1));
    var Y = Math.max(1, Math.round(num(p.free) || 1));
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    var m = b.price - b.cost;
    var baseProfit = X * m;                           // same customer paying for X items today
    var promoProfit = X * b.price - (X + Y) * b.cost; // they pay for X, you give X+Y
    var feasible = promoProfit > 0;
    var needed = feasible ? salesToMatch(b.baseline, baseProfit, promoProfit, setup) : null;
    var extra = feasible ? Math.max(0, Math.ceil(needed - b.baseline - 1e-9)) : null;
    var label = "Buy " + X + " get " + Y + " free";
    var lines = [], warnings = [], headline;

    lines.push("Here, one sale means a customer buying " + X + " and getting " + Y + " free.");
    if (!feasible) {
      headline = "Giving away " + Y + " free " + plural(Y, "item") + " costs more than the profit on the " + X + " purchased, so every sale loses money.";
      lines.push("Each deal would earn " + fmtMoney(promoProfit, b.cur) + " after costs.");
    } else {
      var growth = (extra / b.baseline) * 100;
      headline = extra === 0
        ? "No extra sales needed to match your current profit."
        : "You need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to match your current profit.";
      lines.push("Each deal earns " + fmtMoney(promoProfit, b.cur) + ", compared with " + fmtMoney(baseProfit, b.cur) + " on a normal sale.");
      lines.push("Break-even is " + Math.ceil(needed - 1e-9) + " deals per " + pw + ", compared with your usual " + b.baseline + ".");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs.");
      var leak = b.baseline * (baseProfit - promoProfit);
      if (leak > 0) warnings.push("Regular customers will use the offer too. This costs about " + fmtMoney(leak, b.cur) + " per " + pw + " on sales you would have made anyway.");
    }

    return buildResult({
      type: "bogo", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: baseProfit, promoProfit: promoProfit, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings, detail: { buy: X, free: Y },
      line: { slope: promoProfit, intercept: b.baseline * (promoProfit - baseProfit) - setup }
    });
  }

  // Bundle: your normal sale is the main item; the bundle adds extra items for one price.
  function calcBundle(b, p) {
    var addons = (p.addons || []).map(function (a) { return { price: num(a.price), cost: num(a.cost) }; })
      .filter(function (a) { return a.price > 0 || a.cost > 0; });
    var bundlePrice = num(p.bundlePrice);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    if (!addons.length) return errorResult("bundle", "Add at least one extra item to the bundle, with its normal price and your cost.");
    if (bundlePrice <= 0) return errorResult("bundle", "Enter the price of the whole bundle.");

    var m = b.price - b.cost;
    var addonCost = addons.reduce(function (s, a) { return s + a.cost; }, 0);
    var addonPrice = addons.reduce(function (s, a) { return s + a.price; }, 0);
    var promoProfit = bundlePrice - (b.cost + addonCost);
    var normalTotal = b.price + addonPrice;
    var saving = normalTotal - bundlePrice;
    var feasible = promoProfit > 0;
    var needed = feasible ? salesToMatch(b.baseline, m, promoProfit, setup) : null;
    var extra = feasible ? Math.max(0, Math.ceil(needed - b.baseline - 1e-9)) : null;
    var label = "Bundle at " + fmtMoney(bundlePrice, b.cur);
    var lines = [], warnings = [], headline;

    lines.push("This assumes a typical customer currently buys only the main item, and the bundle adds the extras.");
    if (!feasible) {
      headline = "The bundle price doesn't cover the cost of its items, so every bundle loses money.";
      lines.push("Each bundle would earn " + fmtMoney(promoProfit, b.cur) + " after costs.");
    } else {
      var growth = (extra / b.baseline) * 100;
      if (extra === 0) {
        headline = "Each bundle earns more profit than a normal sale, so no extra customers are needed as long as regulars choose it.";
      } else {
        headline = "You need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to match your current profit.";
      }
      lines.push("Each bundle earns " + fmtMoney(promoProfit, b.cur) + " profit, compared with " + fmtMoney(m, b.cur) + " on a normal sale.");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs.");
      if (saving > 0) lines.push("Customers save " + fmtMoney(saving, b.cur) + " (" + fmtPct((saving / normalTotal) * 100) + ") compared with buying the items separately.");
      var leak = b.baseline * (m - promoProfit);
      if (leak > 0) warnings.push("If regular customers switch to the bundle without buying more, you lose about " + fmtMoney(leak, b.cur) + " per " + pw + ".");
    }
    if (saving <= 0) warnings.push("The bundle costs the same as or more than buying separately, so customers may not see it as a deal.");

    return buildResult({
      type: "bundle", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: promoProfit, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings,
      detail: { saving: saving, normalTotal: normalTotal },
      line: { slope: promoProfit, intercept: b.baseline * (promoProfit - m) - setup }
    });
  }

  // Free samples: pure cost up front, paid back only by customers who come back and buy.
  function calcSamples(b, p) {
    var S = Math.round(num(p.samples));
    if (S <= 0) return errorResult("sample", "Enter how many free samples you will give out.");
    var cs = (p.sampleCost === undefined || p.sampleCost === null || p.sampleCost === "") ? b.cost : Math.max(0, num(p.sampleCost));
    var conv = clamp(num(p.conversion), 0, 100);
    var repeat = Math.max(1, num(p.repeat) || 1);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    var m = b.price - b.cost;
    var total = S * cs + setup;
    var neededCustomers = total / (repeat * m);
    var extra = Math.ceil(neededCustomers - 1e-9);
    var requiredConv = (neededCustomers / S) * 100;
    var feasible = requiredConv <= 100;
    var expectedCustomers = (S * conv) / 100;
    var expectedProfit = expectedCustomers * repeat * m - total;
    var label = S + " free " + plural(S, "sample");
    var lines = [], warnings = [], headline;

    lines.push("Samples and set-up cost " + fmtMoney(total, b.cur) + " in total.");
    if (!feasible) {
      headline = "Even if everyone who tried a sample became a customer, you would not recover the cost.";
    } else {
      headline = "You need about " + extra + " paying " + plural(extra, "customer") + " from the samples (" + fmtPct(requiredConv, 1) + " of recipients) to break even.";
      lines.push("Each new customer brings in " + fmtMoney(repeat * m, b.cur) + " profit over " + repeat + " " + plural(repeat, "purchase") + ".");
    }
    if (conv > 0) {
      lines.push("If " + fmtPct(conv, 1) + " of recipients become customers, you finish " + (expectedProfit >= 0 ? "about " + fmtMoney(expectedProfit, b.cur) + " ahead." : "about " + fmtMoney(-expectedProfit, b.cur) + " behind."));
    }
    warnings.push("Sample customers often buy over the following " + pw + "s rather than all at once, so payback is slower than with a discount.");

    var growth = feasible && b.baseline > 0 ? (extra / b.baseline) * 100 : null;
    var res = buildResult({
      type: "sample", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: m, neededSales: feasible ? extra + b.baseline : null,
      headline: headline, lines: lines, warnings: warnings,
      detail: { totalCost: total, requiredConversionPct: requiredConv, expectedProfit: expectedProfit, neededCustomers: extra }
    });
    // For samples, "extra sales" means extra customers who need to convert.
    res.extraSales = feasible ? extra : null;
    res.growthPct = growth;
    res.rankScore = feasible ? (growth === null ? requiredConv : growth) : Infinity;
    res.risk = riskFromGrowth(growth, feasible);
    res.line = { slope: repeat * m, intercept: -total };
    return res;
  }

  // Loyalty card: buy n, get one free. Members must come back more often to pay for it.
  function calcStamp(b, p) {
    var n = Math.max(2, Math.round(num(p.stamps) || 5));
    var share = clamp(num(p.share), 0, 100);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    if (share <= 0) return errorResult("stamp", "Enter roughly what share of customers might join the card (above 0%).");

    var m = b.price - b.cost;
    var rewardPerPurchase = b.cost / n;
    var m2 = m - rewardPerPurchase;
    var feasible = m2 > 0;
    var members = (b.baseline * share) / 100;
    var label = "Free reward after " + n + " purchases";
    var lines = [], warnings = [], headline, extra = null, uplift = null, needed = null;

    lines.push("After every " + n + " purchases, a member gets a free item that costs you " + fmtMoney(b.cost, b.cur) + ".");
    if (!feasible) {
      headline = "The reward costs more than the profit from the " + n + " purchases that earn it, so the card loses money.";
    } else {
      var E = (members * m + setup) / m2 - members;
      extra = Math.max(0, Math.ceil(E - 1e-9));
      uplift = members > 0 ? (Math.max(0, E) / members) * 100 : 0;
      needed = b.baseline + extra;
      var growth = b.baseline > 0 ? (extra / b.baseline) * 100 : 0;
      headline = extra === 0
        ? "No extra sales needed to cover the card."
        : "Members would need to buy about " + fmtPct(uplift) + " more often, around " + extra + " extra " + plural(extra, "sale") + " per " + pw + ", for the card to pay for itself.";
      lines.push("The reward reduces profit per member purchase from " + fmtMoney(m, b.cur) + " to " + fmtMoney(m2, b.cur) + ".");
      lines.push("This assumes about " + fmtPct(share) + " of your " + b.baseline + " normal sales (" + Math.round(members) + ") come from card members.");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs, such as printing cards and stamps.");
      warnings.push("Rewards are redeemed later, so the cost appears after the extra sales. Payback is slower than a discount but steadier.");
    }

    return buildResult({
      type: "stamp", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: feasible ? m2 : m2, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings,
      detail: { upliftPct: uplift, members: members },
      line: { slope: m2, intercept: members * (m2 - m) - setup }
    });
  }

  // A promotion the student defines themselves: what customers pay, any extra cost per sale, and how many regulars will use it.
  function calcCustom(b, p) {
    var price = num(p.price);
    var extraCost = Math.max(0, num(p.extraCost));
    var share = p.share === "" || p.share === undefined || p.share === null ? 100 : clamp(num(p.share), 0, 100);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    if (price <= 0) return errorResult("custom", "Enter the price customers pay during the promotion.");

    var m = b.price - b.cost;
    var m2 = price - b.cost - extraCost;
    var feasible = m2 > 0;
    var users = (b.baseline * share) / 100;
    var label = fmtMoney(price, b.cur) + " per sale" + (extraCost > 0 ? " plus " + fmtMoney(extraCost, b.cur) + " extra cost" : "");
    var lines = [], warnings = [], headline, needed = null;

    if (!feasible) {
      headline = "At these numbers every sale loses money, so extra customers won't help.";
      lines.push("Each sale would earn " + fmtMoney(m2, b.cur) + " after costs.");
    } else {
      var E = (users * m + setup) / m2 - users;
      var extra = Math.max(0, Math.ceil(E - 1e-9));
      needed = b.baseline + extra;
      var growth = b.baseline > 0 ? (extra / b.baseline) * 100 : 0;
      headline = extra === 0
        ? "No extra sales needed. This promotion doesn't reduce your profit."
        : "You need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to match your current profit.";
      lines.push("Profit on a promotion sale is " + fmtMoney(m2, b.cur) + ", compared with " + fmtMoney(m, b.cur) + " on a normal sale.");
      lines.push("This assumes " + fmtPct(share) + " of your normal sales (" + Math.round(users) + " per " + pw + ") use the promotion.");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs.");
      var leak = users * (m - m2);
      if (leak > 0) warnings.push("Regular customers who use this cost you about " + fmtMoney(leak, b.cur) + " per " + pw + " on sales you would have made anyway.");
    }

    return buildResult({
      type: "custom", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: m2, neededSales: needed, headline: headline, lines: lines, warnings: warnings,
      detail: { users: users },
      line: { slope: m2, intercept: users * (m2 - m) - setup }
    });
  }

  // A subscription or multi-item plan paid for up front. One "sale" here is one new subscriber.
  function calcSubscription(b, p) {
    var price = num(p.planPrice);
    var items = Math.max(1, Math.round(num(p.items) || 0));
    var switchers = Math.max(0, Math.round(num(p.switchers)));
    var normalBuys = p.normalBuys === "" || p.normalBuys === undefined || p.normalBuys === null ? items : Math.max(0, num(p.normalBuys));
    var setup = Math.max(0, num(p.fixed));
    if (price <= 0) return errorResult("subscription", "Enter the price of the whole plan.");
    if (!(num(p.items) >= 1)) return errorResult("subscription", "Enter how many items the plan includes.");

    var m = b.price - b.cost;
    var planProfit = price - items * b.cost;
    var feasible = planProfit > 0;
    var perItem = price / items;
    var label = items + " " + (items === 1 ? b.item : b.items) + " for " + fmtMoney(price, b.cur);
    var lines = [], warnings = [], headline, needed = null;
    var switchChange = switchers * (planProfit - normalBuys * m);
    var intercept = switchChange - setup;

    lines.push("Each subscriber pays " + fmtMoney(price, b.cur) + " for " + items + " " + (items === 1 ? b.item : b.items) + ", or " + fmtMoney(perItem, b.cur) + " each instead of " + fmtMoney(b.price, b.cur) + ".");
    if (!feasible) {
      headline = "The plan price doesn't cover the cost of its " + b.items + ", so every subscriber loses money.";
      lines.push("Each subscriber would earn " + fmtMoney(planProfit, b.cur) + " after costs.");
    } else {
      var extra = intercept >= 0 ? 0 : Math.ceil(-intercept / planProfit - 1e-9);
      needed = b.baseline + extra;
      headline = extra === 0
        ? "No new subscribers needed to cover the plan."
        : "You need about " + extra + " new " + plural(extra, "subscriber") + " to cover the plan.";
      lines.push("Each new subscriber earns " + fmtMoney(planProfit, b.cur) + " profit over the plan.");
      if (switchers > 0) lines.push("This assumes " + switchers + " existing " + plural(switchers, "customer") + " switch to the plan. Each would otherwise buy " + normalBuys + " " + (normalBuys === 1 ? b.item : b.items) + " at full price.");
      if (setup > 0) lines.push("Includes " + fmtMoney(setup, b.cur) + " in set-up costs.");
      if (switchers > 0 && planProfit < normalBuys * m) warnings.push("Existing customers who switch earn you " + fmtMoney(normalBuys * m - planProfit, b.cur) + " less each than they do today.");
      warnings.push("Customers pay up front, which helps cash flow, but you still need to fulfil every item in the plan.");
    }

    return buildResult({
      type: "subscription", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: planProfit, neededSales: needed, headline: headline, lines: lines, warnings: warnings,
      detail: { planProfit: planProfit },
      line: { slope: planProfit, intercept: intercept }
    });
  }

  var PROMO_TYPES = [
    { id: "percent", label: "Percentage discount" },
    { id: "dollar", label: "Fixed-amount discount" },
    { id: "bogo", label: "Buy X get Y free" },
    { id: "bundle", label: "Bundle or combo deal" },
    { id: "sample", label: "Free samples" },
    { id: "stamp", label: "Loyalty or stamp card" },
    { id: "subscription", label: "Subscription or multi-item plan" },
    { id: "custom", label: "Custom promotion" }
  ];

  function calcPromo(type, basics, params) {
    var b = normaliseBasics(basics);
    var p = params || {};
    var err = checkBasics(b, type !== "sample");
    if (err) return errorResult(type, err);
    switch (type) {
      case "percent": return calcDiscount(b, p, true);
      case "dollar": return calcDiscount(b, p, false);
      case "bogo": return calcBogo(b, p);
      case "bundle": return calcBundle(b, p);
      case "sample": return calcSamples(b, p);
      case "stamp": return calcStamp(b, p);
      case "subscription": return calcSubscription(b, p);
      case "custom": return calcCustom(b, p);
      default: return errorResult(type, "Unknown promo type.");
    }
  }

  // Which promo asks the least of you? Lower growth needed = safer.
  function compare(results) {
    var ranked = [];
    results.forEach(function (r, i) {
      if (r && !r.error && r.feasible) ranked.push({ r: r, i: i });
    });
    ranked.sort(function (a, b) { return a.r.rankScore - b.r.rankScore; });
    return { bestIndex: ranked.length ? ranked[0].i : -1, order: ranked.map(function (x) { return x.i; }) };
  }

  /* ---------- Profit goal ---------- */

  function previousPeriod(startStr, period) {
    return periodStart(addDays(startStr, -1), period);
  }

  // How far you are from a goal ({amount, date}) and what pace it needs. Returns null if no valid goal is set.
  function goalPlan(entries, period, goal, today) {
    if (!goal || !(num(goal.amount) > 0) || !validDate(goal.date) || !validDate(today)) return null;
    var amount = num(goal.amount);
    var current = summarise(entries).profit;
    var todayKey = periodStart(today, period), goalKey = periodStart(goal.date, period);
    var future = [], key = todayKey, guard = 0;
    while (key < goalKey && guard < 3000) { key = nextPeriod(key, period); future.push(key); guard++; }

    // Average profit per period over the last (up to) four periods, counting quiet periods as zero.
    var groups = groupByPeriod(entries, period), map = {}, first = groups.length ? groups[0].key : null;
    groups.forEach(function (g) { map[g.key] = g.profit; });
    var sum = 0, count = 0, k = todayKey;
    while (count < 4 && first !== null && k >= first) { sum += map[k] || 0; count++; k = previousPeriod(k, period); }
    var recentAvg = count ? sum / count : 0;

    var n = future.length, remaining = Math.max(0, amount - current);
    return {
      amount: amount, date: goal.date, current: current, remaining: remaining,
      periodsLeft: n, futureKeys: future, todayKey: todayKey,
      neededPerPeriod: n > 0 ? remaining / n : remaining,
      recentAvg: recentAvg,
      projected: current + recentAvg * n,
      reached: current >= amount,
      onTrack: current >= amount || (n > 0 && current + recentAvg * n >= amount),
      passed: goal.date < today
    };
  }

  /* ---------- Stock left ---------- */

  // "out" = none left, "low" = at or below the warning level, "ok" = plenty.
  function stockStatus(item) {
    var qty = Math.max(0, Math.floor(num(item && item.qty)));
    var low = Math.max(0, Math.floor(num(item && item.low)));
    if (qty <= 0) return "out";
    if (qty <= low) return "low";
    return "ok";
  }

  // Items for sale are counted as items, units, low and out. Supplies (packaging and other overheads) are counted separately,
  // so an empty box of wrapping paper never shows up as something a customer cannot buy.
  function stockSummary(items) {
    var out = { items: 0, units: 0, low: 0, out: 0, value: 0, supplies: 0, suppliesLow: 0 };
    (items || []).forEach(function (it) {
      var st = stockStatus(it), qty = Math.max(0, Math.floor(num(it.qty)));
      if (it.kind === "supply") {
        out.supplies++;
        if (st !== "ok") out.suppliesLow++;
        return;
      }
      out.items++;
      out.units += qty;
      out.value += qty * num(it.cost);
      if (st === "low") out.low++;
      if (st === "out") out.out++;
    });
    return out;
  }

  // Labels for menu items, worked out from recorded sales. A sale counts for an item when it carries the item's id or its note matches the item's name.
  // Needs at least two items to compare. Ties share a label.
  function menuInsights(menu, entries, opts) {
    var useMargin = !opts || opts.margin !== false;
    var res = {};
    (menu || []).forEach(function (m) { res[m.id] = { units: 0, sales: 0, labels: [] }; });
    var byName = {};
    (menu || []).forEach(function (m) { byName[String(m.name).trim().toLowerCase()] = m.id; });
    (entries || []).forEach(function (e) {
      if (!e || e.type !== "revenue") return;
      var id = res[e.menuId] ? e.menuId : byName[String(e.note || "").trim().toLowerCase()];
      if (!id || !res[id]) return;
      res[id].units += num(e.qty) > 0 ? Math.floor(num(e.qty)) : 1;
      res[id].sales += num(e.amount);
    });
    var list = menu || [];
    function top(valueOf, eligible) {
      var best = -Infinity, ids = [];
      list.filter(eligible).forEach(function (m) {
        var v = valueOf(m);
        if (v > best + 1e-9) { best = v; ids = [m.id]; } else if (Math.abs(v - best) <= 1e-9) ids.push(m.id);
      });
      return { best: best, ids: ids };
    }
    if (list.length >= 2) {
      var seller = top(function (m) { return res[m.id].units; }, function (m) { return res[m.id].units > 0; });
      var earner = top(function (m) { return res[m.id].sales; }, function (m) { return res[m.id].sales > 0; });
      var withCost = list.filter(function (m) { return num(m.cost) > 0 && num(m.price) > num(m.cost); });
      var margin = useMargin && withCost.length >= 2
        ? top(function (m) { return (num(m.price) - num(m.cost)) / num(m.price); }, function (m) { return withCost.indexOf(m) >= 0; }) : { ids: [] };
      list.forEach(function (m) {
        var l = res[m.id].labels;
        if (m.pick) l.push("Seller's choice");
        if (seller.ids.indexOf(m.id) >= 0 && seller.ids.length < list.length) l.push("Best seller");
        if (earner.ids.indexOf(m.id) >= 0 && seller.ids.indexOf(m.id) < 0 && earner.ids.length < list.length) l.push("Top earner");
        if (margin.ids.indexOf(m.id) >= 0 && margin.ids.length < withCost.length) l.push("Best margin");
      });
    } else {
      list.forEach(function (m) { if (m.pick) res[m.id].labels.push("Seller's choice"); });
    }
    return res;
  }

  var api = {
    menuInsights: menuInsights, stockStatus: stockStatus, stockSummary: stockSummary, goalPlan: goalPlan, previousPeriod: previousPeriod,
    COST_CATEGORIES: COST_CATEGORIES, PROMO_TYPES: PROMO_TYPES, catInfo: catInfo,
    num: num, fmtMoney: fmtMoney, fmtPct: fmtPct, plural: plural, periodWord: periodWord,
    validDate: validDate, addDays: addDays, periodStart: periodStart, nextPeriod: nextPeriod, periodLabel: periodLabel,
    summarise: summarise, groupByPeriod: groupByPeriod, costByCategory: costByCategory,
    breakEvenInfo: breakEvenInfo, kpis: kpis, setCategoryLabels: setCategoryLabels, breakEvenX: breakEvenX,
    suggestFromTracker: suggestFromTracker, calcPromo: calcPromo, compare: compare
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
