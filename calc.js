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
    { id: "materials", label: "Ingredients / materials", kind: "variable" },
    { id: "packaging", label: "Packaging", kind: "variable" },
    { id: "marketing", label: "Marketing & ads", kind: "fixed" },
    { id: "fees", label: "Stall fees, rent & subscriptions", kind: "fixed" },
    { id: "equipment", label: "Equipment & tools", kind: "fixed" },
    { id: "other", label: "Other", kind: "fixed" }
  ];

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

  /* ---------- Plain-English insights ---------- */

  function insights(entries, settings) {
    var cur = (settings && settings.currency) || "$";
    var period = (settings && settings.period) || "week";
    var pw = periodWord(period);
    var list = validEntries(entries);
    var out = [];

    if (!list.length) {
      return [{ kind: "tip", text: "Add your first sale and your first cost in the “Add numbers” tab and I'll start spotting patterns for you." }];
    }

    var k = kpis(list, period);
    var groups = groupByPeriod(list, period);

    // 1. Overall
    if (k.revenue === 0) {
      out.push({ kind: "warn", text: "You've logged costs but no sales yet. Remember to add what customers have paid you, otherwise profit will always look negative." });
    } else if (k.profit > 0) {
      out.push({ kind: "good", text: "So far you've earned " + fmtMoney(k.revenue, cur) + " and spent " + fmtMoney(k.costs, cur) + ", leaving a profit of " + fmtMoney(k.profit, cur) + "." });
    } else if (k.profit < 0) {
      out.push({ kind: "warn", text: "So far you've spent " + fmtMoney(-k.profit, cur) + " more than you've earned. That's common early on (equipment, first batches). The goal now is to reach break-even." });
    } else {
      out.push({ kind: "tip", text: "You're exactly at break-even: sales have covered every cost so far. Every sale from here is profit." });
    }

    // 2. Break-even
    var be = k.breakEven;
    if (be.known && be.possible) {
      if (k.profit < 0 && be.shortfallToDate > 0) {
        out.push({ kind: "tip", text: "You need roughly " + fmtMoney(be.shortfallToDate, cur) + " more in sales to earn back everything you've spent so far." });
      }
      if (be.neededPerPeriod > 0 && be.avgPerPeriod < be.neededPerPeriod) {
        out.push({ kind: "warn", text: "In a typical " + pw + " your costs need about " + fmtMoney(be.neededPerPeriod, cur) + " of sales to be covered, but you're averaging " + fmtMoney(be.avgPerPeriod, cur) + "." });
      } else if (be.neededPerPeriod > 0) {
        out.push({ kind: "good", text: "Your average " + pw + " of " + fmtMoney(be.avgPerPeriod, cur) + " in sales is above the " + fmtMoney(be.neededPerPeriod, cur) + " you need to cover costs." });
      }
    } else if (be.known && !be.possible) {
      out.push({ kind: "warn", text: "Making your items costs more than you sell them for. Selling more won't fix this; raise your prices or cut the cost of each item first." });
    }

    // 3. Biggest cost
    var cats = costByCategory(list);
    if (cats.length) {
      var top = cats[0];
      var tip = "";
      if (top.id === "marketing") tip = " Check that your ads are actually bringing customers in.";
      else if (top.id === "equipment") tip = " Equipment is usually a one-off, so it matters less the more you sell.";
      else if (top.id === "fees") tip = " See if there's a cheaper option, or sell more each time to spread the fee.";
      else if (top.kind === "variable") tip = " It grows with every sale, so cheaper suppliers or buying in bulk could help.";
      out.push({ kind: "tip", text: "Your biggest cost is " + top.label.toLowerCase() + ", " + fmtPct(top.pct) + " of everything you've spent." + tip });
    }

    // 4. Trend
    if (groups.length >= 2) {
      var last = groups[groups.length - 1], prev = groups[groups.length - 2];
      if (last.profit > prev.profit) {
        out.push({ kind: "good", text: "Your latest " + pw + " made " + fmtMoney(last.profit, cur) + " profit, up from " + fmtMoney(prev.profit, cur) + " the " + pw + " before. Nice trend." });
      } else if (last.profit < prev.profit) {
        out.push({ kind: "warn", text: "Your latest " + pw + " made " + fmtMoney(last.profit, cur) + " profit, down from " + fmtMoney(prev.profit, cur) + " the " + pw + " before. Look at what changed (fewer sales, or a one-off cost?)." });
      }
    }

    // 5. Cost of making each sale
    if (k.revenue > 0) {
      var cogsShare = k.cogs / k.revenue;
      if (cogsShare > 0.6) {
        out.push({ kind: "warn", text: "About " + Math.round(cogsShare * 100) + " cents of every " + cur + "1 you sell goes on ingredients and packaging. A small price rise or less waste could lift your profit a lot." });
      } else if (k.margin !== null && k.margin >= 30) {
        out.push({ kind: "good", text: "You keep about " + Math.round(k.margin) + " cents of every " + cur + "1 you sell. That's a healthy margin." });
      } else if (k.margin !== null && k.margin >= 0 && k.margin < 10) {
        out.push({ kind: "warn", text: "Your margin is thin: you keep only about " + Math.round(k.margin) + " cents of every " + cur + "1 you sell, so small surprises can push you into a loss." });
      }
    }

    // 6. Marketing nudge (ties into the promo planner)
    var hasMarketing = cats.some(function (c) { return c.id === "marketing"; });
    if (!hasMarketing && groups.length >= 3) {
      out.push({ kind: "tip", text: "You haven't spent anything on marketing yet. Free things like social posts and word of mouth count too. Try the Promo planner to see what a deal could cost you." });
    }

    // 7. Best period
    if (groups.length >= 3 && k.best) {
      var bestWhen = period === "week" ? "the week of " + k.best.label.replace("Wk of ", "") : k.best.label;
      out.push({ kind: "tip", text: "Your best " + pw + " was " + bestWhen + ", with " + fmtMoney(k.best.profit, cur) + " profit. What was different that time?" });
    }

    return out;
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
      unitCost: coverage >= 0.8 ? round2(variable / qty) : null,
      baseline: Math.max(1, Math.round(qty / n))
    };
  }

  /* ---------- Promo calculators ---------- */

  function riskFromGrowth(g, feasible) {
    if (!feasible) return { level: "loss", label: "Loses money" };
    if (g === null || g === undefined) return { level: "ok", label: "Check your sales" };
    if (g <= 0.0001) return { level: "easy", label: "Safe" };
    if (g <= 10) return { level: "easy", label: "Easy win" };
    if (g <= 30) return { level: "ok", label: "Realistic" };
    if (g <= 75) return { level: "stretch", label: "A stretch" };
    return { level: "risky", label: "Risky" };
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
      detail: o.detail || {}
    };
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
      headline = "At this price you'd lose money on every sale. More customers can't fix that.";
      lines.push("Each sale would earn " + fmtMoney(m2, b.cur) + " after costs (your cost per item is " + fmtMoney(b.cost, b.cur) + ").");
    } else {
      var growth = b.baseline > 0 ? (extra / b.baseline) * 100 : 0;
      headline = extra === 0
        ? "No extra sales needed. This promo costs you nothing compared with normal."
        : "You'd need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) just to earn the same profit as now.";
      lines.push("Each sale now earns " + fmtMoney(m2, b.cur) + " profit instead of " + fmtMoney(m, b.cur) + ".");
      lines.push("That's " + Math.ceil(needed - 1e-9) + " sales per " + pw + " instead of your usual " + b.baseline + ".");
      if (setup > 0) lines.push("This includes " + fmtMoney(setup, b.cur) + " of set-up cost (posters, ads, etc.).");
      var leak = b.baseline * (m - m2);
      if (leak > 0) warnings.push("Your regular customers will use the deal too. That alone costs you about " + fmtMoney(leak, b.cur) + " per " + pw + " on sales you'd have made anyway.");
      if (m2 < m * 0.5) warnings.push("Your profit per sale drops by more than half, so this deal is hard to make pay.");
    }

    return buildResult({
      type: type, label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: m2, neededSales: needed, headline: headline,
      lines: lines, warnings: warnings, detail: { newPrice: newPrice }
    });
  }

  function calcDiscount(b, p, isPercent) {
    var type = isPercent ? "percent" : "dollar";
    var d = num(p.discount);
    var setup = Math.max(0, num(p.fixed));
    if (d <= 0) return errorResult(type, isPercent ? "Enter a discount bigger than 0%." : "Enter a discount bigger than " + b.cur + "0.");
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

    lines.push("A \"sale\" here means one customer buying " + X + " and getting " + Y + " free.");
    if (!feasible) {
      headline = "Giving " + Y + " free " + plural(Y, "item") + " costs more than you make on the " + X + " they pay for, so you'd lose money on every sale.";
      lines.push("Each deal would earn " + fmtMoney(promoProfit, b.cur) + " after costs.");
    } else {
      var growth = (extra / b.baseline) * 100;
      headline = extra === 0
        ? "No extra sales needed to match your current profit."
        : "You'd need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to earn the same profit as now.";
      lines.push("Each deal earns " + fmtMoney(promoProfit, b.cur) + " instead of " + fmtMoney(baseProfit, b.cur) + ".");
      lines.push("That's " + Math.ceil(needed - 1e-9) + " deals per " + pw + " instead of your usual " + b.baseline + ".");
      if (setup > 0) lines.push("This includes " + fmtMoney(setup, b.cur) + " of set-up cost.");
      var leak = b.baseline * (baseProfit - promoProfit);
      if (leak > 0) warnings.push("Regular customers will take the deal too, which costs you about " + fmtMoney(leak, b.cur) + " per " + pw + " on sales you'd have made anyway.");
    }

    return buildResult({
      type: "bogo", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: baseProfit, promoProfit: promoProfit, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings, detail: { buy: X, free: Y }
    });
  }

  // Bundle: your normal sale is the main item; the bundle adds extra items for one price.
  function calcBundle(b, p) {
    var addons = (p.addons || []).map(function (a) { return { price: num(a.price), cost: num(a.cost) }; })
      .filter(function (a) { return a.price > 0 || a.cost > 0; });
    var bundlePrice = num(p.bundlePrice);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    if (!addons.length) return errorResult("bundle", "Add at least one extra item to the bundle (its normal price and what it costs you).");
    if (bundlePrice <= 0) return errorResult("bundle", "Enter the price you'd charge for the whole bundle.");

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

    lines.push("We assume your normal customer buys just the main item today, and the bundle gets them to add the extras.");
    if (!feasible) {
      headline = "The bundle price doesn't cover what all the items cost you, so you'd lose money on every bundle.";
      lines.push("Each bundle would earn " + fmtMoney(promoProfit, b.cur) + " after costs.");
    } else {
      var growth = (extra / b.baseline) * 100;
      if (extra === 0) {
        headline = "Each bundle earns more than your normal sale, so no extra customers are needed. You just need your regulars to choose it.";
      } else {
        headline = "You'd need about " + extra + " extra " + plural(extra, "sale") + " per " + pw + " (" + fmtPct(growth) + " more than usual) to earn the same profit as now.";
      }
      lines.push("Each bundle earns " + fmtMoney(promoProfit, b.cur) + " profit versus " + fmtMoney(m, b.cur) + " on a normal sale.");
      if (setup > 0) lines.push("This includes " + fmtMoney(setup, b.cur) + " of set-up cost.");
      if (saving > 0) lines.push("Customers save " + fmtMoney(saving, b.cur) + " (" + fmtPct((saving / normalTotal) * 100) + ") compared with buying everything separately.");
      var leak = b.baseline * (m - promoProfit);
      if (leak > 0) warnings.push("If your regulars switch to the bundle without buying more, you lose about " + fmtMoney(leak, b.cur) + " per " + pw + ".");
    }
    if (saving <= 0) warnings.push("The bundle costs the same as (or more than) buying the items separately, so customers won't see it as a deal.");

    return buildResult({
      type: "bundle", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: promoProfit, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings,
      detail: { saving: saving, normalTotal: normalTotal }
    });
  }

  // Free samples: pure cost up front, paid back only by customers who come back and buy.
  function calcSamples(b, p) {
    var S = Math.round(num(p.samples));
    if (S <= 0) return errorResult("sample", "Enter how many free samples you'd hand out.");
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

    lines.push("The samples (and set-up) cost you " + fmtMoney(total, b.cur) + " in total.");
    if (!feasible) {
      headline = "Even if every single person who tried a sample became a customer, you wouldn't earn back the cost.";
    } else {
      headline = "You'd need about " + extra + " " + plural(extra, "sample") + "-trier" + (extra === 1 ? "" : "s") + " to become paying " + plural(extra, "customer") + " (" + fmtPct(requiredConv, 1) + " of everyone who gets a sample) to break even.";
      lines.push("Each new customer earns you " + fmtMoney(repeat * m, b.cur) + " in profit over " + repeat + " " + plural(repeat, "purchase") + ".");
    }
    if (conv > 0) {
      lines.push("If " + fmtPct(conv, 1) + " of people convert, you'd end up " + (expectedProfit >= 0 ? "about " + fmtMoney(expectedProfit, b.cur) + " ahead." : "about " + fmtMoney(-expectedProfit, b.cur) + " behind."));
    }
    warnings.push("Customers from samples often buy over the following " + pw + "s, not all at once, so the payback is slower than a discount.");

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
    return res;
  }

  // Loyalty card: buy n, get one free. Members must come back more often to pay for it.
  function calcStamp(b, p) {
    var n = Math.max(2, Math.round(num(p.stamps) || 5));
    var share = clamp(num(p.share), 0, 100);
    var setup = Math.max(0, num(p.fixed));
    var pw = periodWord(b.period);
    if (share <= 0) return errorResult("stamp", "Enter roughly what share of your customers might join the card (more than 0%).");

    var m = b.price - b.cost;
    var rewardPerPurchase = b.cost / n;
    var m2 = m - rewardPerPurchase;
    var feasible = m2 > 0;
    var members = (b.baseline * share) / 100;
    var label = "Buy " + n + ", get 1 free card";
    var lines = [], warnings = [], headline, extra = null, uplift = null, needed = null;

    lines.push("Every " + n + " purchases a member gets a free item that costs you " + fmtMoney(b.cost, b.cur) + ".");
    if (!feasible) {
      headline = "The free reward costs more than the profit from the " + n + " purchases that earn it, so the card loses money.";
    } else {
      var E = (members * m + setup) / m2 - members;
      extra = Math.max(0, Math.ceil(E - 1e-9));
      uplift = members > 0 ? (Math.max(0, E) / members) * 100 : 0;
      needed = b.baseline + extra;
      var growth = b.baseline > 0 ? (extra / b.baseline) * 100 : 0;
      headline = extra === 0
        ? "No extra sales needed to cover the card."
        : "Members would need to buy about " + fmtPct(uplift) + " more often, around " + extra + " extra " + plural(extra, "sale") + " per " + pw + ", for the card to pay for itself.";
      lines.push("The reward trims your profit on each member purchase from " + fmtMoney(m, b.cur) + " to " + fmtMoney(m2, b.cur) + ".");
      lines.push("We assume about " + fmtPct(share) + " of your " + b.baseline + " normal sales (" + Math.round(members) + ") come from card members.");
      if (setup > 0) lines.push("This includes " + fmtMoney(setup, b.cur) + " of set-up cost (printing cards, stamps).");
      warnings.push("Rewards are claimed later, so the cost shows up after the extra sales. It's slower but steadier than a discount.");
    }

    return buildResult({
      type: "stamp", label: label, b: b, feasible: feasible, baseline: b.baseline,
      baseProfit: m, promoProfit: feasible ? m2 : m2, neededSales: needed,
      headline: headline, lines: lines, warnings: warnings,
      detail: { upliftPct: uplift, members: members }
    });
  }

  var PROMO_TYPES = [
    { id: "percent", label: "Percentage discount" },
    { id: "dollar", label: "Dollar discount" },
    { id: "bogo", label: "Buy X get Y free" },
    { id: "bundle", label: "Bundle / combo deal" },
    { id: "sample", label: "Free samples" },
    { id: "stamp", label: "Loyalty / stamp card" }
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

  var api = {
    COST_CATEGORIES: COST_CATEGORIES, PROMO_TYPES: PROMO_TYPES, catInfo: catInfo,
    num: num, fmtMoney: fmtMoney, fmtPct: fmtPct, plural: plural, periodWord: periodWord,
    validDate: validDate, addDays: addDays, periodStart: periodStart, nextPeriod: nextPeriod, periodLabel: periodLabel,
    summarise: summarise, groupByPeriod: groupByPeriod, costByCategory: costByCategory,
    breakEvenInfo: breakEvenInfo, kpis: kpis, insights: insights,
    suggestFromTracker: suggestFromTracker, calcPromo: calcPromo, compare: compare
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
