# ProfitPal 💰

A free, friendly profit tracker and promo planner for student start-ups.

- **Add numbers**: log sales and costs in a simple form
- **My results**: profit, margin, break-even, a chart over time, and plain-English tips
- **Promo planner**: find out how many *extra* customers a discount, buy-X-get-Y, bundle, free samples or loyalty card needs before it pays off, and compare up to three promos side by side
- **Learn**: a glossary with (?) tooltips everywhere ("What is COGS?")
- Everything is saved **in the browser only**. No accounts, no servers, nothing uploaded.

It is plain HTML, CSS and JavaScript. There is nothing to install or build, which makes it easy to host on GitHub Pages and easy for other students to fork and change.

---

## Part 1: Put it on GitHub and get a live website

You need a free GitHub account (github.com). Pick **Option A** (no software) or **Option B** (command line).

### Option A: in the browser, no software needed

1. Unzip the `profitpal` folder on your computer.
2. Go to github.com and click **+** (top right) → **New repository**.
3. Name it `profitpal`, keep it **Public**, and click **Create repository**.
4. On the new repo page click **uploading an existing file**.
5. Open the unzipped folder and drag in **everything inside it**: `index.html`, `README.md`, and the `css`, `js` and `tests` folders. (Don't upload `node_modules` if you have one.)
   Folders must keep their structure. Dragging the folders themselves works in Chrome, Edge and Firefox.
6. Scroll down and click **Commit changes**.
7. Go to **Settings → Pages** (left sidebar).
8. Under **Build and deployment → Source** choose **Deploy from a branch**. Under **Branch** choose `main` and `/ (root)`, then **Save**.
9. Wait 1–2 minutes and refresh the page. A link appears at the top: `https://YOUR-USERNAME.github.io/profitpal/`. That's your live app. Share the link with anyone.

### Option B: with Git (command line)

```bash
cd profitpal
git init
git add .
git commit -m "First version of ProfitPal"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/profitpal.git
git push -u origin main
```
Then do steps 7–9 above to turn on GitHub Pages.

### Checking it works
Open the live link, click **Explore with example data**, and look at the results and Promo planner tabs. If the page looks unstyled, a folder was uploaded in the wrong place. `index.html` must sit next to the `css` and `js` folders.

### Updating it later
Edit a file on GitHub (click the file → ✏️ pencil → **Commit changes**). The live site updates in a minute or two.

---

## Part 2: Customise how it looks

All the colours and sizes are at the top of **`css/style.css`**. Change a value and the whole app updates.

```css
:root {
  --brand: #0f766e;      /* main colour: buttons, active tab */
  --brand-soft: #d9f2ee; /* light tint of it */
  --good: #15803d;       /* profit (green) */
  --bad: #c62828;        /* loss (red) */
  --radius: 14px;        /* how round the corners are */
  --base-size: 17px;     /* overall text size */
  --max-width: 880px;    /* how wide it gets on big screens */
}
```

Try a purple theme: set `--brand: #6d28d9;` and `--brand-soft: #ede9fe;`. There's a second block just below it for dark mode (it switches automatically if the user's phone or computer is in dark mode).

| I want to change… | Edit this |
|---|---|
| Name, logo emoji, tagline | `index.html` → the `<header>` section (`💰`, `ProfitPal`) and the `<title>` |
| Tab names and emoji | `index.html` → the five `<button role="tab">` lines |
| Definitions in the (?) tooltips | `js/glossary.js` (plain text, one block per word) |
| Cost categories (e.g. add "Delivery") | `js/calc.js` → `COST_CATEGORIES` at the top. `kind: "variable"` means it grows with each sale (COGS), `"fixed"` means it doesn't. |
| Currency options | `js/app.js` → search for `datalist`, or students can just type their own symbol in Settings |
| The wording of tips ("Your biggest cost is…") | `js/calc.js` → the `insights` function |
| The wording of promo results | `js/calc.js` → the `calc…` functions near the bottom |

---

## Part 3: Add features later

The code is split so each job lives in one place:

| File | What it does |
|---|---|
| `index.html` | The page skeleton and tabs |
| `css/style.css` | Looks (colours, spacing) |
| `js/calc.js` | **All the maths**: profit, break-even, insights, the five promo calculators |
| `js/storage.js` | Saving in the browser, backup/restore, example data |
| `js/glossary.js` | Plain-English definitions |
| `js/app.js` | Builds each screen and connects the buttons |
| `tests/` | Automatic checks that the maths and screens still work |

### Add a new promo type (e.g. "Happy hour")
1. In `js/calc.js`, write a `calcHappyHour(b, p)` function (copy `calcBogo` as a starting point) and add a `case "happyhour":` in `calcPromo`, plus an entry in `PROMO_TYPES`.
2. In `js/app.js`, add a `case "happyhour":` in `fieldsFor` listing the input boxes it needs.
3. Done. The form, the live results and the side-by-side comparison pick it up automatically.

### Add a new tab (e.g. "Goals")
1. `index.html`: add a `<button role="tab" id="t-goals" data-tab="goals" …>` and a `<section id="tab-goals" role="tabpanel" hidden></section>`.
2. `js/app.js`: add `"goals"` to `TABS`, add a line to `render()`, and write `renderGoals()`.

### Add a new glossary word
Add an entry in `js/glossary.js`, then anywhere in `app.js` use `term("yourkey", "Words to show")` to get the (?) button.

### Saved data and new fields
Saved data carries a version number (`DATA_VERSION` in `storage.js`). When you add a new field, raise the number and add a step in `migrate()`. Students' existing data then upgrades without breaking.

### Run the automatic checks (optional)
You need [Node.js](https://nodejs.org). In the project folder:
```bash
npm install
npm test
```
This checks the maths against hand-worked examples and clicks through every screen in a pretend browser. Run it after every change. If something breaks, it tells you what.

### Ideas for next versions
- Edit an entry (right now you delete and re-add)
- "What's the biggest discount I can afford?" in the promo planner
- Save several promo plans by name
- Target setting ("I want $200 profit this month")
- Print or PDF summary for a class presentation

Use GitHub **Issues** as a to-do list, and make a new **branch** for each feature so you can roll back anything that doesn't work.

---

## Part 4: What about Power BI?

Power BI is great for analysts, but it isn't a good fit for this app:

- It needs a Microsoft account and doesn't run on GitHub Pages, which only hosts plain web pages.
- Sharing a Power BI dashboard publicly ("Publish to web") makes the data visible to anyone with the link, and students' business numbers shouldn't be public.
- It's built for analysts, which works against your goal of being friendly for students with no business background.

What I'd do instead: keep this simple interface for students, and use the built-in export. **Settings → Back up and export** downloads your data as **CSV** files (all entries, or a summary by day/week/month). Those open directly in **Excel, Google Sheets, Looker Studio and Power BI** if a student, or you, ever wants deeper analysis.

---

## Privacy

Everything is stored in your own browser (`localStorage`). Nothing is sent anywhere, and there is no tracking. Clearing your browser's site data erases it, so use **Settings → Download backup** regularly.

## Honest limits

- The promo planner gives a *guide*, not a promise. It assumes the promo lasts one day/week/month and that your regular customers also use the deal (the cautious case).
- It's a learning tool, not financial advice.

## Licence
MIT. Free to use, change and share.
