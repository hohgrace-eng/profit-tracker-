# ProfitPal

A profit tracker and promotion planner for student businesses. Choose a business type first, then use:

- **Overview:** record sales and costs on the left. The chart on the right updates as you type and stays in view as you scroll. You can also set an optional profit goal, which the chart projects as a path to the goal date. The transaction list follows the daily, weekly or monthly setting, with arrows to move between periods. Under costs by category, a short list suggests ways to reduce the biggest costs.
- **Menu / Classes / Services:** what the business offers. The tab name depends on the business type (see below).
- **Stock:** track how many of each item you have left to sell, with a low-stock alert.
- **Promotions:** compare ready-made promotions for your type of business and see how many extra sales each one needs to cover its cost. This includes subscription or multi-item plans. Choose "Add and edit" on any recommendation, then rename it or change any of its numbers.
- **Glossary:** definitions of the terms used in the app.

Everything is stored in the browser only. Nothing is uploaded.

## Publish on GitHub

All files sit in one flat list, so you can select them all and upload them together.

1. Unzip the download.
2. Open your repository on github.com and choose **Add file → Upload files**.
3. Select all the files from the unzipped folder and drag them in. Files with the same name replace the old ones.
4. Choose **Commit changes**.
5. Go to **Settings → Pages**. Set Source to *Deploy from a branch*, Branch to `main` and `/ (root)`, then choose **Save**.
6. After a minute or two the site is available at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

Refresh with Ctrl+Shift+R (Cmd+Shift+R on Mac) to see updates.

## Customise it

Open a file on GitHub, choose the pencil icon, make your edit, then choose **Commit changes**.

| To change | Edit |
|---|---|
| Business types, their wording, starting numbers and promotion ideas | `businesses.js` |
| Colours, fonts, text size and corner radius | `style.css` (the `:root` block at the top). The main green is `--brand`. Accent colours are `--warn-soft` (yellow), `--orange` and `--info-soft` (blue) |
| App name, logo, tab names and icons | `index.html` (the logo is a small SVG at the top) |
| Glossary definitions | `glossary.js` |
| Cost categories and promotion calculations | `calc.js` |
| Screens, labels and buttons | `app.js` |

### Add a business type
Open `businesses.js`, copy one block (for example `flowers`), paste it below the last one and change:
- `id` (one lowercase word), `emoji` (shown on the picker only) and `label`
- `item` and `items`, the words used in forms (for example "bouquet" and "bouquets")
- `price`, `cost` and `baseline`, the starting numbers in the promotion planner
- `categories`, the names of the cost categories
- `ideas`, the ready-made promotions

### Stock
Each item is either an **item for sale** or a **supply or overhead** (packaging, ingredients, tools). Supplies are listed separately and show "Running low" or "Used up" instead of "Out of stock", so an empty roll of wrapping paper is not counted as something customers cannot buy. Supplies are not offered when you record a sale. Each item has a low-stock alert level. At or below it the card shows "Low stock", and at zero it shows "Out of stock". The Overview tab also shows a reminder. When you record a sale you can choose an item under "Deduct from stock" and its quantity goes down by the number sold. Stock is saved with everything else and included in backups. The code is `renderStock` in `app.js`. The calculations (`stockStatus` and `stockSummary`) are in `calc.js`.

Bouquet and food and drink businesses can also set an expiry date on each item. On that date the remaining stock is removed automatically and the card keeps a note of how many were removed. There is one expiry date per item, so update it when you restock. The date box only shows on cards that have a date. Use "Add expiry date" on a card to add one. To turn this on for another business type, add `perishable: true` to it in `businesses.js`.

### Menu, classes and services
Each business type has a `menuKind` in `businesses.js`:
- `products` (bouquets, food and drink, crafts, clothing, other): shown as a menu, with the name, a dotted line and the price on the right. Labels are added from your sales: Best seller (most units sold), Top earner (most sales), Best margin (highest margin) and Seller's choice, which you set yourself. To count sales, pick the item under "Menu item" when you record a sale. The labels are worked out by `menuInsights` in `calc.js`.
- `classes` (tutoring): classes with a price per student, seats, students enrolled, a schedule (days, dates, times) and income per session.
- `services`: one combined section with a price list and a schedule. A service can be one time, every week, every 2 weeks or every month.

The tab names, labels and help text are in `menuInfo` in `app.js`, and the data is saved under `menu`.

### Profit goal, cost tips and subscriptions
- The goal is saved under `goal` in the browser data. The calculation is `goalPlan` in `calc.js`, and the card is `fillGoal` in `app.js`.
- Cost tips come from `COST_TIPS` in `businesses.js`. A business can override a category tip with its own `tips` block.
- Subscription ideas (for example "Monthly bouquet subscription") are normal entries in each business's `ideas` list. They use the `subscription` type, where one extra sale means one new subscriber.

### Business stages and recommendations
On the Promotions tab you choose a stage (Just starting, Established, Holiday period or Quiet period; tutoring uses Exam season and School holidays) and see a "Best fit" list for your business type. Promotions that would lose money at your own numbers are left out of the top picks.

In `businesses.js`:
- `STAGES` lists the stages. A business can rename them with `stageLabels` and replace any reason with its own `why` block (tutoring does both).
- `WHY` holds the one-line reason shown under each recommendation, by stage and promotion type.
- In each business, `recommend` lists the best ideas for each stage as positions in that business's `ideas` list (0 is the first idea), best first. Edit these numbers to change what is recommended.

The **Compare top 3** button loads the top picks into the planner so they appear together on the chart.

### Add a promotion type
Write a `calc…` function in `calc.js` (copy `calcBogo`), add it to `calcPromo` and `PROMO_TYPES`, then add its input fields in `fieldsFor` in `app.js`. Return a `line` (slope and intercept) so it appears on the chart.

## Reading the promotion chart
Each promotion is a line. The horizontal axis shows extra sales won. The vertical axis shows how much more or less profit you make than with no promotion. Where a line crosses the zero line is its break-even point. A faded dashed line never crosses zero, which means the promotion loses money on every sale.

## Using your data elsewhere
Settings includes CSV exports that open in Excel, Google Sheets and Power BI, and a backup file you can restore.

MIT licence.
