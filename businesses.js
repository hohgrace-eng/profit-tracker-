/* businesses.js
 * The business types students can choose from, and which promos suit each one at each stage.
 *
 * Each business sets: the words used (item, items), starting numbers for the promo planner,
 * what the cost categories are called, what each promo type is called, a list of ready-made promo
 * ideas, and "recommend": for each business STAGE, which ideas fit best (numbers are positions in
 * the ideas list, best first; the first one is counted as position 0).
 *
 * The emoji is only shown on the business picker screen.
 *
 * TO ADD YOUR OWN BUSINESS TYPE: copy one block below, change the id and the words, keep the same keys.
 *
 * Promo idea "type" is one of: percent, dollar, bogo, bundle, sample, stamp
 * and "params" fills in that promo's boxes:
 *   percent: discount            dollar: discount
 *   bogo: buy, free              bundle: bundlePrice, a1price, a1cost, a2price, a2cost
 *   sample: samples, sampleCost, conversion, repeat      stamp: stamps, share
 */
(function (root) {
  "use strict";

  // The four stages a student business moves through.
  var STAGES = [
    { id: "launch", label: "Just starting" },
    { id: "steady", label: "Established" },
    { id: "holiday", label: "Holiday period" },
    { id: "slow", label: "Quiet period" }
  ];

  // Some businesses are busy at different times of year. These replace the stage names for that business.
  // The stage keeps its meaning: "holiday" is the high-demand stage and "slow" is the low-demand stage.
  function stageLabel(b, id) {
    var over = b && b.stageLabels && b.stageLabels[id];
    if (over) return over;
    return (STAGES.filter(function (s) { return s.id === id; })[0] || {}).label || id;
  }

  // The one-line reason under a recommendation. A business can override any reason with its own "why" block.
  function why(b, stage, type) {
    return (b && b.why && b.why[stage] && b.why[stage][type]) || (WHY[stage] && WHY[stage][type]) || "";
  }


  // One-line reason for each promo type at each stage.
  var WHY = {
    launch: {
      sample: "Free samples let new customers try you with no commitment.",
      dollar: "A small first-order discount is low cost and brings in new customers.",
      percent: "A launch discount draws attention. Keep it modest while margins are thin.",
      bundle: "Bundles raise what each new customer spends on a first order.",
      bogo: "Giving away stock is expensive when you have few customers. Use it with care.",
      stamp: "More useful once you have regulars, but it can start the habit early.",
      subscription: "Not a priority with few customers, but a plan can secure early repeat buyers."
    },
    steady: {
      stamp: "Gives regular customers a reason to come back more often.",
      bundle: "Raises what each regular spends without lowering your prices.",
      bogo: "Rewards larger orders from customers you already have.",
      percent: "Regulars will use it too, so it can cost more than it brings in.",
      dollar: "Works well as a referral reward, since only people who bring a friend get it.",
      sample: "Useful for introducing existing customers to something new.",
      subscription: "Repeat customers pay up front, which makes your income more predictable."
    },
    holiday: {
      bundle: "Demand is already high, so sell larger sets instead of cutting prices.",
      bogo: "Increases volume while customers are already buying.",
      percent: "Demand is high, so you may not need discounts. Keep them small.",
      stamp: "Brings holiday shoppers back after the busy period ends.",
      sample: "Most effective where there are crowds.",
      dollar: "A small discount can win gift shoppers who are comparing sellers.",
      subscription: "Gift plans sell well in busy periods and keep customers after the holiday."
    },
    slow: {
      percent: "A time-limited discount can fill quiet days.",
      bogo: "Helps move sales when demand is low.",
      dollar: "A small voucher can persuade hesitant customers.",
      stamp: "Keeps regulars coming back through quiet weeks.",
      bundle: "Sets increase spend per customer when customers are few.",
      sample: "A free sample can win back customers who have drifted away.",
      subscription: "A plan gives customers a reason to keep buying when demand is low."
    }
  };

  var LIST = [
    {
      id: "flowers", emoji: "💐", label: "Bouquets",
      menuKind: "products", menuHint: "Mini bouquet",
      perishable: true,
      item: "bouquet", items: "bouquets", samples: "mini bouquets",
      price: "15", cost: "6", baseline: "20",
      tips: { materials: "Set up a weekly standing order with a wholesaler and favour in-season flowers, which cost less. Order only what you expect to sell, since cut flowers expire." },
      categories: { materials: "Flowers and stems", packaging: "Wrapping and ribbon", marketing: "Ads and posters", fees: "Stall fees and delivery", equipment: "Vases and tools", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy more, get one free", bundle: "Bouquet + extra bundle", sample: "Free mini bouquets", stamp: "Loyalty card", subscription: "Bouquet subscription" },
      ideas: [
        { name: "Mother's Day 15% off", type: "percent", params: { discount: "15" } },
        { name: "Bouquet + chocolate bundle", type: "bundle", params: { bundlePrice: "18", a1price: "4", a1cost: "2" } },
        { name: "Buy 2 get 1 free", type: "bogo", params: { buy: "2", free: "1" } },
        { name: "Free mini bouquets", type: "sample", params: { samples: "20", sampleCost: "2", conversion: "15", repeat: "2" } },
        { name: "5th bouquet free card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "First order $3 off", type: "dollar", params: { discount: "3" } },
        { name: "Valentine's gift set", type: "bundle", params: { bundlePrice: "28", a1price: "8", a1cost: "3", a2price: "5", a2cost: "2" } },
        { name: "Weekday flash 20% off", type: "percent", params: { discount: "20" } },
        { name: "Monthly bouquet subscription (12 for $150)", type: "subscription", params: { planPrice: "150", items: "12", switchers: "3", normalBuys: "12", fixed: "30" } },
        { name: "Annual 5-bouquet pack ($65)", type: "subscription", params: { planPrice: "65", items: "5", switchers: "2", normalBuys: "5", fixed: "20" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [8, 4, 1], holiday: [6, 1, 0], slow: [7, 2, 9] }
    },
    {
      id: "food", emoji: "🧁", label: "Food and drink",
      menuKind: "products", menuHint: "Vanilla cupcake",
      perishable: true,
      item: "item", items: "items", samples: "tasters",
      price: "4", cost: "1.5", baseline: "60",
      tips: { materials: "Buy staples in bulk or on a recurring order, and plan your menu around the ingredients that are cheapest that week." },
      categories: { materials: "Ingredients", packaging: "Cups and packaging", marketing: "Ads and posters", fees: "Stall fees", equipment: "Equipment", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy one get one free", bundle: "Combo deal", sample: "Free tasters", stamp: "Stamp card", subscription: "Drink pass" },
      ideas: [
        { name: "20% off this week", type: "percent", params: { discount: "20" } },
        { name: "Drink + snack combo", type: "bundle", params: { bundlePrice: "6", a1price: "3", a1cost: "1" } },
        { name: "Buy 1 get 1 free", type: "bogo", params: { buy: "1", free: "1" } },
        { name: "Free tasters", type: "sample", params: { samples: "30", sampleCost: "0.5", conversion: "20", repeat: "3" } },
        { name: "5th item free stamp card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "First-time customer $1 off", type: "dollar", params: { discount: "1" } },
        { name: "Happy hour 15% off", type: "percent", params: { discount: "15" } },
        { name: "Festive treat set", type: "bundle", params: { bundlePrice: "10", a1price: "4", a1cost: "1.5", a2price: "3", a2cost: "1" } },
        { name: "10-item pass ($32)", type: "subscription", params: { planPrice: "32", items: "10", switchers: "5", normalBuys: "10", fixed: "10" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 1, 2], holiday: [7, 1, 2], slow: [6, 2, 0] }
    },
    {
      id: "tutoring", emoji: "📚", label: "Tutoring and homework help",
      menuKind: "classes", menuHint: "Year 9 maths group",
      stageLabels: { holiday: "Exam season", slow: "School holidays" },
      why: {
        holiday: {
          bundle: "Students want more sessions before exams, so sell larger packs instead of cutting prices.",
          bogo: "Rewards students who book a block of sessions while demand is high.",
          percent: "Demand is high, so you may not need discounts. Keep them small.",
          stamp: "Keeps students booking regularly through the exam run-up.",
          sample: "Not needed while demand is high, but a trial can fill spare seats.",
          dollar: "A small referral reward brings in friends who are revising together.",
          subscription: "A monthly plan covers a student's revision period and keeps them booked."
        },
        slow: {
          percent: "A time-limited discount can fill sessions while school is out.",
          bogo: "Helps keep students booking while demand is low.",
          dollar: "A small voucher can persuade families to book a holiday session.",
          stamp: "Keeps regular students coming back during the break.",
          bundle: "Catch-up packs raise spend per student when fewer are booking.",
          sample: "A free trial can bring in students to prepare for next term.",
          subscription: "A plan gives students a reason to keep going over the break."
        }
      },
      item: "session", items: "sessions", samples: "free trials",
      price: "20", cost: "2", baseline: "8",
      tips: { materials: "Share worksheets digitally instead of printing, and reuse materials across students." },
      categories: { materials: "Worksheets and printing", packaging: "Handouts and supplies", marketing: "Ads and posters", fees: "Room or platform fees", equipment: "Books and tools", other: "Other" },
      typeLabels: { percent: "First session offer", dollar: "Money off", bogo: "Buy sessions, get one free", bundle: "Study pack", sample: "Free trial session", stamp: "Loyalty card", subscription: "Monthly plan" },
      ideas: [
        { name: "First session 50% off", type: "percent", params: { discount: "50" } },
        { name: "Study pack (2 sessions)", type: "bundle", params: { bundlePrice: "35", a1price: "20", a1cost: "2" } },
        { name: "Buy 4 sessions get 1 free", type: "bogo", params: { buy: "4", free: "1" } },
        { name: "Free trial session", type: "sample", params: { samples: "10", sampleCost: "4", conversion: "40", repeat: "6" } },
        { name: "6th session free card", type: "stamp", params: { stamps: "5", share: "60" } },
        { name: "Refer a friend: $5 off", type: "dollar", params: { discount: "5" } },
        { name: "Exam-season pack (3 sessions)", type: "bundle", params: { bundlePrice: "50", a1price: "20", a1cost: "2", a2price: "20", a2cost: "2" } },
        { name: "Off-peak 20% off", type: "percent", params: { discount: "20" } },
        { name: "Monthly plan (4 sessions, $72)", type: "subscription", params: { planPrice: "72", items: "4", switchers: "2", normalBuys: "4", fixed: "0" } }
      ],
      recommend: { launch: [3, 0, 5], steady: [4, 1, 2], holiday: [6, 1, 2], slow: [7, 2, 5] }
    },
    {
      id: "crafts", emoji: "🎨", label: "Handmade crafts",
      menuKind: "products", menuHint: "Beaded bracelet",
      item: "piece", items: "pieces", samples: "mini pieces",
      price: "12", cost: "4", baseline: "15",
      tips: { materials: "Buy materials in larger quantities and plan designs that use offcuts and leftovers." },
      categories: { materials: "Craft materials", packaging: "Packaging and labels", marketing: "Ads and posters", fees: "Market fees and shipping", equipment: "Tools and equipment", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy more, get one free", bundle: "Gift set", sample: "Free mini pieces", stamp: "Loyalty card" },
      ideas: [
        { name: "10% off", type: "percent", params: { discount: "10" } },
        { name: "Gift set", type: "bundle", params: { bundlePrice: "20", a1price: "8", a1cost: "3" } },
        { name: "Buy 2 get 1 free", type: "bogo", params: { buy: "2", free: "1" } },
        { name: "Free mini keychains", type: "sample", params: { samples: "20", sampleCost: "1", conversion: "15", repeat: "2" } },
        { name: "5th piece free card", type: "stamp", params: { stamps: "5", share: "40" } },
        { name: "First order $2 off", type: "dollar", params: { discount: "2" } },
        { name: "Holiday gift box", type: "bundle", params: { bundlePrice: "30", a1price: "10", a1cost: "4", a2price: "8", a2cost: "3" } },
        { name: "Clearance 25% off", type: "percent", params: { discount: "25" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 1, 2], holiday: [6, 1, 0], slow: [7, 2, 0] }
    },
    {
      id: "clothing", emoji: "👕", label: "Clothing and thrift",
      menuKind: "products", menuHint: "Vintage denim jacket",
      item: "item", items: "items", samples: "free accessories",
      price: "10", cost: "4", baseline: "25",
      tips: { materials: "Source stock in bulk lots or from a regular supplier, and price items using what you paid for the whole lot." },
      categories: { materials: "Stock (clothing purchases)", packaging: "Bags and tags", marketing: "Ads and posters", fees: "Market fees", equipment: "Racks and mirrors", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy more, get one free", bundle: "Outfit bundle", sample: "Free accessory", stamp: "Loyalty card" },
      ideas: [
        { name: "20% off", type: "percent", params: { discount: "20" } },
        { name: "Outfit bundle", type: "bundle", params: { bundlePrice: "25", a1price: "12", a1cost: "5", a2price: "8", a2cost: "3" } },
        { name: "Buy 2 get 1 free", type: "bogo", params: { buy: "2", free: "1" } },
        { name: "Free scrunchie samples", type: "sample", params: { samples: "20", sampleCost: "0.5", conversion: "15", repeat: "2" } },
        { name: "5th item free card", type: "stamp", params: { stamps: "5", share: "40" } },
        { name: "First purchase $2 off", type: "dollar", params: { discount: "2" } },
        { name: "Holiday outfit set", type: "bundle", params: { bundlePrice: "30", a1price: "12", a1cost: "5", a2price: "8", a2cost: "3" } },
        { name: "End-of-season 30% off", type: "percent", params: { discount: "30" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 1, 2], holiday: [6, 1, 2], slow: [7, 2, 0] }
    },
    {
      id: "services", emoji: "🧼", label: "Services (cleaning, photography, pet care)",
      menuKind: "services", menuHint: "Dog walking, 30 minutes",
      item: "booking", items: "bookings", samples: "free mini-sessions",
      price: "30", cost: "5", baseline: "6",
      tips: { materials: "Buy supplies in bulk or on a repeat order, and make your own where it is safe and quick to do." },
      categories: { materials: "Supplies", packaging: "Travel", marketing: "Ads and posters", fees: "Booking or platform fees", equipment: "Equipment", other: "Other" },
      typeLabels: { percent: "First booking offer", dollar: "Referral discount", bogo: "Buy bookings, get one free", bundle: "Package deal", sample: "Free mini-session", stamp: "Loyalty card", subscription: "Monthly care plan" },
      ideas: [
        { name: "First booking 20% off", type: "percent", params: { discount: "20" } },
        { name: "Referral: $5 off", type: "dollar", params: { discount: "5" } },
        { name: "Buy 3 get 1 free", type: "bogo", params: { buy: "3", free: "1" } },
        { name: "Free mini-session", type: "sample", params: { samples: "8", sampleCost: "6", conversion: "40", repeat: "4" } },
        { name: "5th booking free card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "2-booking package", type: "bundle", params: { bundlePrice: "55", a1price: "30", a1cost: "5" } },
        { name: "Festive season package", type: "bundle", params: { bundlePrice: "80", a1price: "30", a1cost: "5", a2price: "30", a2cost: "5" } },
        { name: "Quiet-week 15% off", type: "percent", params: { discount: "15" } },
        { name: "Monthly plan (4 bookings, $110)", type: "subscription", params: { planPrice: "110", items: "4", switchers: "2", normalBuys: "4", fixed: "0" } }
      ],
      recommend: { launch: [3, 0, 1], steady: [4, 5, 2], holiday: [6, 5, 1], slow: [7, 2, 1] }
    },
    {
      id: "other", emoji: "✨", label: "Other",
      menuKind: "products", menuHint: "Item name",
      item: "item", items: "items", samples: "free samples",
      price: "10", cost: "4", baseline: "20",
      categories: { materials: "Ingredients and materials", packaging: "Packaging", marketing: "Marketing and advertising", fees: "Fees, rent and subscriptions", equipment: "Equipment and tools", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy X get Y free", bundle: "Bundle or combo deal", sample: "Free samples", stamp: "Loyalty card" },
      ideas: [
        { name: "10% off", type: "percent", params: { discount: "10" } },
        { name: "Buy 1 get 1 free", type: "bogo", params: { buy: "1", free: "1" } },
        { name: "Bundle deal", type: "bundle", params: { bundlePrice: "14", a1price: "6", a1cost: "2" } },
        { name: "Free samples", type: "sample", params: { samples: "20", sampleCost: "1", conversion: "15", repeat: "2" } },
        { name: "5th one free card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "First order $2 off", type: "dollar", params: { discount: "2" } },
        { name: "Festive bundle", type: "bundle", params: { bundlePrice: "20", a1price: "8", a1cost: "3", a2price: "6", a2cost: "2" } },
        { name: "Quiet-time 20% off", type: "percent", params: { discount: "20" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 2, 1], holiday: [6, 2, 1], slow: [7, 1, 0] }
    }
  ];

  // Ways to reduce costs, by category. A business can override any of these with its own "tips" object.
  var COST_TIPS = {
    materials: "Buy items you use every week in bulk or on a recurring supplier order. Suppliers often give lower prices for regular orders.",
    packaging: "Use one or two standard sizes and order in bulk. Ask suppliers whether a subscription or repeat-order price is available for items you reorder often.",
    marketing: "Start with free channels such as social posts and word of mouth. Note which ones bring in customers before paying for ads.",
    fees: "Compare per-event fees with a monthly rate, share a stall with another seller, and cancel any subscription you no longer use.",
    equipment: "Borrow, rent or buy second-hand before buying new. Renting by the month can cost less than buying for a short season.",
    other: "Review each of these costs and cut any that don't bring in sales."
  };

  function costTip(business, categoryId) {
    return (business && business.tips && business.tips[categoryId]) || COST_TIPS[categoryId] || COST_TIPS.other;
  }

  function get(id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return null;
  }

  var api = { LIST: LIST, STAGES: STAGES, stageLabel: stageLabel, why: why, WHY: WHY, COST_TIPS: COST_TIPS, costTip: costTip, get: get };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPBusinesses = api;
})(typeof window !== "undefined" ? window : globalThis);
