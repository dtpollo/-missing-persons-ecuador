# The Prototype: Missing Persons in Ecuador (D3)

A web page with four linked views, built with D3 v7. The interface is in Spanish.

## How to open it

From this folder (`prototipo/`):

```
python -m http.server 8765
```

Then open <http://127.0.0.1:8765> in a web browser. It works without internet: D3 and TopoJSON are in `lib/`.

## The four views

| View | What it shows | Requirement |
|---|---|---|
| V1 Map | Cases by province, as counts or as rates per 100,000 people per year. Click a province to zoom into its cantons. Two layers: filled areas ("Áreas") or circles ("Círculos"), where the size of each circle is the number of cases in the current selection | R2, R5 |
| V2 Timeline | Cases per month. Drag to choose a period, or press "Reproducir" (play) to move a 12-month window from 2017 to 2025 | R1, R5 |
| V3 Pyramid | Age and sex of the selected cases, compared with the whole country | R3 |
| V4 Resolution curve | Share of people found after each day, by year (Kaplan-Meier), with a 95 % confidence band and a table of counts | R5 |

Any selection in one view filters all the other views (R4). Each view ignores its own selection, so it keeps its context: for example, the map still shows every province while one is selected.

The requirements are:

- **R1** See how cases change over time.
- **R2** See where cases happen.
- **R3** See who goes missing (sex and age).
- **R4** Compare a place, a period or a group with the rest.
- **R5** Know how much each comparison can be trusted.

## How the tool shows uncertainty (R5)

| Problem | What the tool does |
|---|---|
| Few cases | Map areas with fewer than 20 cases are hatched (dashed circles in the circle layer). Percentages are hidden when a selection has fewer than 20 cases. The pyramid warns below 100 cases. |
| Rates of small places jump around | In rate mode, each tooltip gives the 95 % confidence interval of the rate. The color range is set by areas with at least 20 cases, so one extreme rate from a tiny canton (hatched) does not wash out the other colors. |
| Privacy | Numbers from 1 to 4 are shown as "< 5". On the map, areas with fewer than 5 cases are grey and have no circle. |
| Recent cases are still open | V4 uses Kaplan-Meier, so open cases count only for the time they have been observed. The last six months of V2 are dashed and marked "Provisional", because late reports still arrive. |
| Motive known only after the person is found | Open cases never have a motive. So the violent share is computed over **found** cases, and V4 does not draw curves when "Solo causa violenta" is on (every curve would reach 100 %). |
| Categories that change over time | With "Solo causa violenta" on, V2 marks January 2022, when new violent categories start to appear. |

## Other interactions

- **Counts or rates** ("Conteo" / "Tasa por 100 000"): the map of areas can show cases per 100,000 people per year, using INEC population. Circles always show counts (their size), so rates need the "Áreas" layer. Rates are not available with an age and sex filter, because INEC has no population by age and sex for each canton; the map then shows counts and says why.
- **Summary numbers** at the top: cases (with the yearly rate of the selected place and period), still missing, found within 30 days, and violent cause.
- **Filter chips**: each active filter is a chip; its × removes only that filter. "Limpiar selección" removes all.
- **Map**: mouse wheel or + / − to zoom, drag to move, the frame button to go back to the selected province. The breadcrumb ("Ecuador › Guayas › Guayaquil") goes up one level.
- **Timeline**: other views update while you drag. The tooltip compares each month with the same month one year before. Esc stops the animation.
- **Pyramid**: click anywhere in a row to filter that group. The tooltip gives the difference from the national share, in percentage points.
- **Resolution curve**: move the pointer to read all years on one day; the closest curve is highlighted. Click the chart or the legend to pin a year.
- **How to read each view**: the "?" button next to each title opens a short box in plain Spanish that explains the marks, colors, hatching and circles of that view. It closes with ×, Esc or the same button.
- **Colors**: the map goes from pale yellow through teal to dark blue, and the resolution curves from yellow green (2017) to indigo (2025). Several hues make neighbouring values easier to tell apart than one hue. These two changes, and the name "Círculos" (before: "Burbujas"), came from an informal session with a non-expert user.
- **Theme**: the sun/moon button switches between dark and light mode. The browser remembers the choice.
- Animations are turned off when the system setting "reduce motion" is on.

## Links to a selection

The selection is saved in the page address, so it can be shared or repeated. Examples:

- Esmeraldas, violent cause only: `http://127.0.0.1:8765/#prov=08&violentos=1`
- Guayaquil, Jan 2024 to Dec 2025, women aged 15 to 19: `http://127.0.0.1:8765/#canton=0901&desde=84&hasta=107&sexo=M&edad=3`
- Esmeraldas with circles: `http://127.0.0.1:8765/#prov=08&capa=burbujas`
- Rates, violent cause only, 2024: `http://127.0.0.1:8765/#medida=tasa&violentos=1&desde=84&hasta=95`

Months go from 0 (January 2017) to 107 (December 2025). Age groups go from 0 ("0 a 4") to 17 ("85 o más"). Wrong values in the address are ignored.

## Code

| File | What it does |
|---|---|
| `index.html` | Page layout |
| `css/estilo.css` | Styles and all colors (dark and light mode) |
| `js/main.js` | Loads the data, creates the views, summary numbers, chips, page address |
| `js/estado.js` | Shared selection and cross-filtering |
| `js/km.js` | Kaplan-Meier estimate (Greenwood 95 % confidence interval) and the count table |
| `js/tasas.js` | Population by canton, province and country; rates per 100,000 per year and their 95 % interval |
| `js/utiles.js` | Number formats, color theme, animation, tooltip, "< 5" rule |
| `js/v1_mapa.js` … `js/v4_resolucion.js` | One file per view |

## Checks we ran (6 Dec 2026)

- The page loads in about 0.2 s and each filter change takes about 7 ms (headless Chromium, 75,764 cases), so filtering feels instant, even while dragging.
- No errors in the browser console during a scripted tour: province and canton clicks, period drag, pyramid click, violent filter, circle layer, theme, Galápagos, a wrong address, and the play animation.
- The Kaplan-Meier values match the `lifelines` Python library to two decimals (years 2017, 2021 and 2025, at days 7, 30 and 365).
- The rate confidence intervals match the exact Poisson interval (computed with SciPy) to two decimals from 4 cases up; the tool never shows a rate below 5 cases.
- Rate mode was tested at country, province and canton level, with a period, with violent cases only, with an age and sex filter (falls back to counts), with circles (rate button disabled) and in light mode, with no console errors.
- The page fits a 390 px phone screen without horizontal scrolling.

Checks after the user feedback changes (7 Dec 2026, Firefox 161 on Linux):

- From a fresh copy, the three notebooks rebuild all data files byte for byte (except line endings).
- A scripted test clicked all 24 provinces and all 36 pyramid rows: the summary showed the exact number of reports of each selection every time, the page address stored the selection, and there were no console errors. Selecting a province takes a median of 32 ms until the next frame.
- The "?" boxes open below their button, close with ×, Esc or the button, and work in light and dark mode.

## Data

The files in `data/` are made by `../notebooks/03_datos_visualizacion.ipynb`. See `../README.md` to rebuild them and `../DATA_DICTIONARY.md` for every column.

## Colors

All colors are CSS variables in `css/estilo.css`, and the views read them from there. In both modes, the man/woman color pair was checked for color blindness (difference ΔE ≥ 10 under protanopia, deuteranopia and tritanopia) and for a contrast of at least 3:1 with the background.

## Known limitations

- The line in V2 still shows its exact shape for very small selections; only the printed numbers are hidden below 5.
- The map, the pyramid and the curves need a mouse or touch; they cannot be used with the keyboard yet.
