/* glossary.js
 * Plain-English definitions shown on the Glossary tab.
 * To add a term: add a new key below with a name, a one-line "short" definition and a "long" explanation.
 */
(function (root) {
  "use strict";

  var GLOSSARY = {
    revenue: {
      name: "Sales (revenue)",
      short: "The total amount customers pay you.",
      long: "This is the money coming in before any costs are subtracted. Selling 10 cupcakes at $3 each gives sales of $30."
    },
    cost: {
      name: "Costs (expenses)",
      short: "Everything you spend to run the business.",
      long: "This includes ingredients, packaging, advertising and fees. Recording costs is the only way to know whether you are actually making money."
    },
    profit: {
      name: "Profit",
      short: "Sales minus costs.",
      long: "If you took $100 in sales and spent $70, your profit is $30. A negative result is a loss."
    },
    margin: {
      name: "Profit margin",
      short: "The share of your sales you keep as profit.",
      long: "Profit divided by sales, shown as a percentage. A 25% margin means you keep 25 cents of every $1 in sales."
    },
    cogs: {
      name: "COGS (cost of goods sold)",
      short: "The direct cost of the items you sold.",
      long: "This covers ingredients, materials and packaging. It rises and falls with the number of items sold, and it excludes costs such as advertising and stall fees."
    },
    unitcost: {
      name: "Cost per item",
      short: "What it costs you to make one item.",
      long: "Add up the ingredients and packaging for a single item. A cupcake with $0.80 of ingredients and $0.20 of packaging costs $1.00."
    },
    contribution: {
      name: "Profit per item",
      short: "Selling price minus cost per item.",
      long: "Also called contribution margin. A cupcake that sells for $3 and costs $1 to make earns $2 per item. This figure determines how quickly you reach break-even."
    },
    breakeven: {
      name: "Break-even",
      short: "The point where sales equal costs.",
      long: "At break-even you have no profit and no loss. Every sale after that point adds to profit."
    },
    fixedcost: {
      name: "Fixed costs",
      short: "Costs that stay the same however much you sell.",
      long: "Examples are a stall fee, a website or equipment. You pay them whether you sell 1 item or 100."
    },
    variablecost: {
      name: "Variable costs",
      short: "Costs that rise as you sell more.",
      long: "Examples are ingredients and packaging. If you sell twice as much, these roughly double."
    },
    baseline: {
      name: "Normal sales (baseline)",
      short: "The sales you would make without a promotion.",
      long: "A promotion can only be judged against your usual sales. Anything above the baseline counts as extra sales from the promotion."
    },
    breakevenpromo: {
      name: "Promotion break-even",
      short: "The extra sales a promotion needs to cover its cost.",
      long: "Discounts and free items reduce your profit. Promotion break-even is the number of sales above your normal level that you need so the promotion leaves you no worse off."
    },
    discount: {
      name: "Discount",
      short: "An amount taken off the normal price.",
      long: "A 20% discount on a $10 item means customers pay $8. Your cost stays the same, so profit per item falls and you need more sales to make up the difference."
    },
    stampcard: {
      name: "Loyalty or stamp card",
      short: "A free reward after a set number of purchases.",
      long: "For example, buy 5 and get the sixth free. The reward costs you money, but it can bring customers back more often."
    },
    cannibalisation: {
      name: "Discounting regular customers",
      short: "Existing customers using an offer they did not need.",
      long: "When regular customers use a discount, you lose money on sales you would have made anyway. This is why the promotion planner asks for your normal sales."
    }
  };

  var api = { GLOSSARY: GLOSSARY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPGlossary = api;
})(typeof window !== "undefined" ? window : globalThis);
