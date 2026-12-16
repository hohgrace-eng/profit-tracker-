/* glossary.js
 * Plain-English definitions used for the (?) tooltips and the Learn tab.
 * To add a term: add a new key below, then put data-term="yourkey" on any
 * element in index.html and it gets a tooltip automatically.
 */
(function (root) {
  "use strict";

  var GLOSSARY = {
    revenue: {
      name: "Revenue",
      short: "All the money customers pay you.",
      long: "Revenue (also called sales or income) is the total money coming in from customers before you subtract anything. If you sell 10 cupcakes at $3, your revenue is $30."
    },
    cost: {
      name: "Costs",
      short: "Money you spend to run the business.",
      long: "Costs (or expenses) are everything you pay out: ingredients, packaging, ads, stall fees. Tracking them is how you find out if you are really making money."
    },
    profit: {
      name: "Profit",
      short: "Money left after paying all costs.",
      long: "Profit = revenue minus costs. If you earned $100 and spent $70, your profit is $30. A negative profit is a loss."
    },
    margin: {
      name: "Profit margin",
      short: "How many cents you keep from every dollar of sales.",
      long: "Margin = profit divided by revenue, as a percentage. A 25% margin means you keep 25 cents of every $1 you sell. Higher is healthier."
    },
    cogs: {
      name: "COGS (cost of goods sold)",
      short: "What it costs to make the things you sold.",
      long: "COGS is the direct cost of each item you sell, like ingredients and packaging. If you sell more, COGS goes up. It does not include things like ads or stall rental."
    },
    unitcost: {
      name: "Cost per item",
      short: "What it costs you to make one item.",
      long: "Add up the ingredients and packaging for one item. A cupcake that needs $0.80 of ingredients and $0.20 of packaging costs $1.00 each."
    },
    contribution: {
      name: "Profit per item",
      short: "Selling price minus cost per item.",
      long: "Also called contribution margin. If you sell a cupcake for $3 and it costs $1 to make, you earn $2 profit per item. This number decides how fast you break even."
    },
    breakeven: {
      name: "Break-even",
      short: "The point where you've earned back everything you spent.",
      long: "Break-even is when revenue equals costs: no profit, no loss. Every sale after that point is profit. Knowing it tells you how much you must sell to be safe."
    },
    fixedcost: {
      name: "Fixed costs",
      short: "Costs that don't change with how much you sell.",
      long: "Things like a stall fee, a website, or equipment. You pay them whether you sell 1 item or 100."
    },
    variablecost: {
      name: "Variable costs",
      short: "Costs that grow when you sell more.",
      long: "Things like ingredients and packaging. Sell twice as much and these roughly double."
    },
    baseline: {
      name: "Normal sales (baseline)",
      short: "How many sales you'd get with no promo.",
      long: "To judge a promo fairly you need to know your usual sales. Anything above that baseline is the 'extra' the promo brought in."
    },
    breakevenpromo: {
      name: "Promo break-even",
      short: "Extra sales needed to pay for the promo.",
      long: "A promo costs you money (discounts, free items). Promo break-even is how many extra sales on top of your normal ones you need so that the promo doesn't leave you worse off."
    },
    discount: {
      name: "Discount",
      short: "Money taken off the normal price.",
      long: "A 20% discount on a $10 item means customers pay $8. Your cost stays the same, so your profit per item shrinks, which is why discounts need more sales to pay off."
    },
    stampcard: {
      name: "Loyalty / stamp card",
      short: "Buy a set number, get a free reward.",
      long: "E.g. 'buy 5, get the 6th free'. The reward costs you money, but it can bring customers back more often."
    },
    cannibalisation: {
      name: "Giving discounts to people who'd have paid full price",
      short: "Existing customers using a promo they didn't need.",
      long: "If your regular customers use a discount, you lose money on sales you would have made anyway. This is why the promo planner asks for your normal sales."
    }
  };

  var api = { GLOSSARY: GLOSSARY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPGlossary = api;
})(typeof window !== "undefined" ? window : globalThis);
