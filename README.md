# ProfitPal 💰

A profit tracker and promo planner for student businesses. Pick your kind of business first, then:

- **My business:** type in sales and costs on the left. The graph on the right updates as you type and stays in view as you scroll.
- **Promo planner:** pick ready-made promo ideas for your kind of business, change the numbers, and watch the graph show how many extra sales each promo needs to pay off.

Everything is saved in the browser only. Nothing is uploaded.

## Put it on GitHub (no folders, so uploading is easy)

All files sit in one flat list, so you can select them all and drag them in.

1. Unzip the download.
2. Open your repository on github.com, click **Add file → Upload files**.
3. Select **all the files** from the unzipped folder and drag them in. Files with the same name replace the old ones.
4. Click **Commit changes**.
5. **Settings → Pages →** Source: *Deploy from a branch* → Branch: `main` and `/ (root)` → **Save**.
6. After a minute your site is at `https://YOUR-USERNAME.github.io/REPOSITORY-NAME/`.

Refresh with Ctrl+Shift+R (Cmd+Shift+R on Mac) to see updates.

## Customise it

Open a file on GitHub, click the pencil icon ✏️, edit, then **Commit changes**.

| I want to change… | File |
|---|---|
| The business types, their words, starting numbers and promo ideas | `businesses.js` |
| Colours, fonts, text size, corner roundness | `style.css` (the `:root` block at the top). The main green is `--brand`; accents are `--warn-soft` (yellow), `--orange` and `--info-soft` (blue) |
| App name, logo and tab names and icons | `index.html` (the logo is a small SVG at the top) |
| Glossary words | `glossary.js` |
| Cost categories and promo maths | `calc.js` |
| Screens and buttons | `app.js` |

### Add your own business type
Open `businesses.js`, copy one block (for example the `flowers` one), paste it below, and change:
- `id` (one lowercase word), `emoji`, `label`
- `item` / `items` (the words used in forms, like "bouquet" / "bouquets")
- `price`, `cost`, `baseline` (the starting numbers in the promo planner)
- `categories` (what the cost types are called)
- `ideas` (the one-click promo ideas)

### Stock left
The **Stock** tab tracks how many of each item you have ready to sell. Each item has a "warn me at" level: at or below it the card turns yellow ("Running low"), at zero it turns coral ("Sold out"), and the Home tab shows a restock reminder. When you log a sale you can pick an item under "Take from stock" and its count goes down by the number sold. Stock is saved with everything else and is included in backups. The code is `renderStock` in `app.js`; the maths (`stockStatus`, `stockSummary`) is in `calc.js`.

### Stages and recommendations
On the Promo planner tab, students pick a stage (Just starting, Steady & growing, Holiday rush, Slow period) and see a "Best fit" list for their business. Promos that would lose money at the student's own numbers are left out of the top picks.
In `businesses.js`:
- `STAGES` is the list of stages (name, emoji).
- `WHY` is the one-line reason shown under each pick, per stage and promo type.
- In each business, `recommend` lists the best ideas per stage as positions in that business's `ideas` list (0 is the first idea), best first. Edit these numbers to change what is recommended.
- The **Compare these 3** button puts the top picks side by side on the graph.

### Add a promo type
Write a `calc…` function in `calc.js` (copy `calcBogo`), add it in `calcPromo` and `PROMO_TYPES`, then add its input boxes in `fieldsFor` in `app.js`. Return a `line` (slope and intercept) so it shows on the graph.

## How the graph reads
Each promo is a line. The bottom axis is how many **extra** sales you win. The side axis is how much **more or less** profit you make compared with not running the promo. Where a line crosses the dashed zero line is the break-even point. A dashed faded line never crosses zero, which means the promo loses money on every sale.

## Using the data elsewhere
Settings has CSV downloads that open in Excel, Google Sheets and Power BI, and a backup file you can restore.

MIT licence.
