/* businesses.js
 * The business types students can choose from, and which promos suit each one at each stage.
 *
 * Each business sets: the words used (item, items), starting numbers for the promo planner,
 * what the cost categories are called, what each promo type is called, a list of ready-made promo
 * ideas, and "recommend": for each business STAGE, which ideas fit best (numbers are positions in
 * the ideas list, best first; the first one is counted as position 0).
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
    { id: "launch", emoji: "🚀", label: "Just starting" },
    { id: "steady", emoji: "📈", label: "Steady & growing" },
    { id: "holiday", emoji: "🎄", label: "Holiday rush" },
    { id: "slow", emoji: "🐢", label: "Slow period" }
  ];

  // One-line reason for each promo type at each stage.
  var WHY = {
    launch: {
      sample: "Lets people try you for free, which is how strangers become first customers.",
      dollar: "A small first-order discount costs little and gets new people through the door.",
      percent: "A launch offer gets attention. Keep it small while your profit per sale is thin.",
      bundle: "Raises what each new customer spends from the very first order.",
      bogo: "Gives away a lot while you have few customers, so use it carefully.",
      stamp: "Better once you have regulars, but it plants the habit early."
    },
    steady: {
      stamp: "Gives your regulars a reason to come back more often.",
      bundle: "Raises what each regular spends without cutting your price.",
      bogo: "Rewards bigger orders from customers you already have.",
      percent: "Regulars use it too, so it can cost more than it brings in.",
      dollar: "Works well as a referral reward: only people who bring a friend get it.",
      sample: "Good for showing existing customers something new."
    },
    holiday: {
      bundle: "Demand is already high, so sell bigger sets instead of cutting prices.",
      bogo: "Moves more volume while people are buying anyway.",
      percent: "In a rush you may not need discounts, so keep them small.",
      stamp: "Brings holiday shoppers back after the rush is over.",
      sample: "Hand them out where the crowds are.",
      dollar: "A small money-off can win gift shoppers choosing between sellers."
    },
    slow: {
      percent: "A time-limited discount fills quiet days.",
      bogo: "Gets sales moving when it's quiet.",
      dollar: "A small voucher nudges people who were hesitating.",
      stamp: "Keeps your regulars coming through the quiet weeks.",
      bundle: "Sets sell more per customer when customers are few.",
      sample: "Win back customers who drifted away with a free taste."
    }
  };

  var LIST = [
    {
      id: "flowers", emoji: "💐", label: "Flowers & plants",
      item: "bouquet", items: "bouquets", samples: "mini bouquets",
      price: "15", cost: "6", baseline: "20",
      categories: { materials: "Flowers & stems", packaging: "Wrapping & ribbon", marketing: "Ads & posters", fees: "Stall fees & delivery", equipment: "Vases & tools", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy more, get one free", bundle: "Bouquet + extra bundle", sample: "Free mini bouquets", stamp: "Loyalty card" },
      ideas: [
        { name: "Mother's Day 15% off", type: "percent", params: { discount: "15" } },
        { name: "Bouquet + chocolate bundle", type: "bundle", params: { bundlePrice: "18", a1price: "4", a1cost: "2" } },
        { name: "Buy 2 get 1 free", type: "bogo", params: { buy: "2", free: "1" } },
        { name: "Free mini bouquets", type: "sample", params: { samples: "20", sampleCost: "2", conversion: "15", repeat: "2" } },
        { name: "5th bouquet free card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "First order $3 off", type: "dollar", params: { discount: "3" } },
        { name: "Valentine's gift set", type: "bundle", params: { bundlePrice: "28", a1price: "8", a1cost: "3", a2price: "5", a2cost: "2" } },
        { name: "Weekday flash 20% off", type: "percent", params: { discount: "20" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 1, 2], holiday: [6, 1, 0], slow: [7, 2, 4] }
    },
    {
      id: "food", emoji: "🧁", label: "Food & drinks",
      item: "item", items: "items", samples: "tasters",
      price: "4", cost: "1.5", baseline: "60",
      categories: { materials: "Ingredients", packaging: "Cups & packaging", marketing: "Ads & posters", fees: "Stall fees", equipment: "Equipment", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy one get one free", bundle: "Combo deal", sample: "Free tasters", stamp: "Stamp card" },
      ideas: [
        { name: "20% off this week", type: "percent", params: { discount: "20" } },
        { name: "Drink + snack combo", type: "bundle", params: { bundlePrice: "6", a1price: "3", a1cost: "1" } },
        { name: "Buy 1 get 1 free", type: "bogo", params: { buy: "1", free: "1" } },
        { name: "Free tasters", type: "sample", params: { samples: "30", sampleCost: "0.5", conversion: "20", repeat: "3" } },
        { name: "5th item free stamp card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "First-time customer $1 off", type: "dollar", params: { discount: "1" } },
        { name: "Happy hour 15% off", type: "percent", params: { discount: "15" } },
        { name: "Festive treat set", type: "bundle", params: { bundlePrice: "10", a1price: "4", a1cost: "1.5", a2price: "3", a2cost: "1" } }
      ],
      recommend: { launch: [3, 5, 0], steady: [4, 1, 2], holiday: [7, 1, 2], slow: [6, 2, 0] }
    },
    {
      id: "tutoring", emoji: "📚", label: "Homework help & tutoring",
      item: "session", items: "sessions", samples: "free trials",
      price: "20", cost: "2", baseline: "8",
      categories: { materials: "Worksheets & printing", packaging: "Handouts & supplies", marketing: "Ads & posters", fees: "Room or platform fees", equipment: "Books & tools", other: "Other" },
      typeLabels: { percent: "First session offer", dollar: "Money off", bogo: "Buy sessions, get one free", bundle: "Study pack", sample: "Free trial session", stamp: "Loyalty card" },
      ideas: [
        { name: "First session 50% off", type: "percent", params: { discount: "50" } },
        { name: "Study pack (2 sessions)", type: "bundle", params: { bundlePrice: "35", a1price: "20", a1cost: "2" } },
        { name: "Buy 4 sessions get 1 free", type: "bogo", params: { buy: "4", free: "1" } },
        { name: "Free trial session", type: "sample", params: { samples: "10", sampleCost: "4", conversion: "40", repeat: "6" } },
        { name: "6th session free card", type: "stamp", params: { stamps: "5", share: "60" } },
        { name: "Refer a friend: $5 off", type: "dollar", params: { discount: "5" } },
        { name: "Exam-season pack (3 sessions)", type: "bundle", params: { bundlePrice: "50", a1price: "20", a1cost: "2", a2price: "20", a2cost: "2" } },
        { name: "Off-peak 20% off", type: "percent", params: { discount: "20" } }
      ],
      recommend: { launch: [3, 0, 5], steady: [4, 1, 2], holiday: [6, 1, 2], slow: [7, 2, 5] }
    },
    {
      id: "crafts", emoji: "🎨", label: "Handmade crafts",
      item: "piece", items: "pieces", samples: "mini pieces",
      price: "12", cost: "4", baseline: "15",
      categories: { materials: "Craft materials", packaging: "Packaging & labels", marketing: "Ads & posters", fees: "Market fees & shipping", equipment: "Tools & equipment", other: "Other" },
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
      id: "clothing", emoji: "👕", label: "Clothing & thrift",
      item: "item", items: "items", samples: "free accessories",
      price: "10", cost: "4", baseline: "25",
      categories: { materials: "Stock (buying clothes)", packaging: "Bags & tags", marketing: "Ads & posters", fees: "Market fees", equipment: "Racks & mirrors", other: "Other" },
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
      id: "services", emoji: "🧼", label: "Services (cleaning, photos, pet care…)",
      item: "booking", items: "bookings", samples: "free mini-sessions",
      price: "30", cost: "5", baseline: "6",
      categories: { materials: "Supplies", packaging: "Travel", marketing: "Ads & posters", fees: "Booking or platform fees", equipment: "Equipment", other: "Other" },
      typeLabels: { percent: "First booking offer", dollar: "Referral discount", bogo: "Buy bookings, get one free", bundle: "Package deal", sample: "Free mini-session", stamp: "Loyalty card" },
      ideas: [
        { name: "First booking 20% off", type: "percent", params: { discount: "20" } },
        { name: "Referral: $5 off", type: "dollar", params: { discount: "5" } },
        { name: "Buy 3 get 1 free", type: "bogo", params: { buy: "3", free: "1" } },
        { name: "Free mini-session", type: "sample", params: { samples: "8", sampleCost: "6", conversion: "40", repeat: "4" } },
        { name: "5th booking free card", type: "stamp", params: { stamps: "5", share: "50" } },
        { name: "2-booking package", type: "bundle", params: { bundlePrice: "55", a1price: "30", a1cost: "5" } },
        { name: "Festive season package", type: "bundle", params: { bundlePrice: "80", a1price: "30", a1cost: "5", a2price: "30", a2cost: "5" } },
        { name: "Quiet-week 15% off", type: "percent", params: { discount: "15" } }
      ],
      recommend: { launch: [3, 0, 1], steady: [4, 5, 2], holiday: [6, 5, 1], slow: [7, 2, 1] }
    },
    {
      id: "other", emoji: "✨", label: "Something else",
      item: "item", items: "items", samples: "free samples",
      price: "10", cost: "4", baseline: "20",
      categories: { materials: "Ingredients / materials", packaging: "Packaging", marketing: "Marketing & ads", fees: "Stall fees, rent & subscriptions", equipment: "Equipment & tools", other: "Other" },
      typeLabels: { percent: "Percentage off", dollar: "Money off", bogo: "Buy X get Y free", bundle: "Bundle / combo deal", sample: "Free samples", stamp: "Loyalty card" },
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

  function get(id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i];
    return null;
  }

  var api = { LIST: LIST, STAGES: STAGES, WHY: WHY, get: get };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PPBusinesses = api;
})(typeof window !== "undefined" ? window : globalThis);
