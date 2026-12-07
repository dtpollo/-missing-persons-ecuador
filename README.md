# Where People Go Missing in Ecuador

An interactive tool to explore **75,764 missing person reports** in Ecuador, from 2017 to 2025. It shows **when** and **where** people go missing, **who** they are, and **how fast** they are found. It also shows **how much each comparison can be trusted**.

![The tool in rate mode](img/vista_general.png)

Course project for *Visualization Design* (ECMC-COM-1128, 2026SEM02), Yachay Tech University. Author: Daniel I. Troya.

The tool and the notebooks are in Spanish, because the data and the intended users are Ecuadorian. This documentation is in English.

## Try it in one minute

You only need Python 3. No packages, no internet.

```bash
cd prototipo
python -m http.server 8765
```

Open <http://127.0.0.1:8765> in your browser. (The local server is needed because browsers block data files opened directly from the disk.)

## What you'll find

| Folder | What is inside |
|---|---|
| `prototipo/` | The tool: HTML, CSS and JavaScript with D3. See [`prototipo/README.md`](prototipo/README.md) for every view and interaction. |
| `data/raw/` | The original files, exactly as downloaded (see below). |
| `notebooks/` | The data pipeline: `01` cleans, `02` explores (charts only), `03` builds the files for the tool. |
| `DATA_DICTIONARY.md` | Every column, in the source data and in the files of the tool. |

## The data and where it comes from

All three sources are open and public.

| Data | Source | What we use | Downloaded |
|---|---|---|---|
| **Missing person reports** | Ministerio del Interior del Ecuador, *Personas Desaparecidas*, on the [Open Data Portal of Ecuador](https://www.datosabiertos.gob.ec/dataset/personas-desaparecidas/resource/a9364f2d-079f-4a11-9808-d8ba9eea8ed1). License: CC BY. | 75,764 reports, 26 columns, 2017 to 2025, 24 provinces and 221 cantons. Version updated on 17 Sep 2026. | 5 Oct 2026 |
| **Population** | INEC, [*Estimaciones y Proyecciones de Población, revisión 2024*](https://www.ecuadorencifras.gob.ec/estimaciones-y-proyecciones-de-poblacion-revision-2024/) (based on the 2022 census). | Population of each canton on 30 June, 2017 to 2025, to compute rates per 100,000 people. | 6 Dec 2026 |
| **Canton map** | INEC 2012 canton limits, ArcGIS layer [*Cantones del Ecuador*](https://services7.arcgis.com/iFGeGXTAJXnjq0YN/ArcGIS/rest/services/Cantones_del_Ecuador/FeatureServer/0) (field `DPA_CANTON`). | 224 shapes: 221 cantons and 3 undefined zones. | 6 Nov 2026 |

Each report is one person reported missing whose case was assigned to a prosecutor. It includes the dates, the place (province and canton), sex, age, the status of the case (found alive, found dead, or still missing) and the likely motive.

**Keep in mind:** the Ministry updates the file every month, so a new download can give slightly different numbers. All the results in this repository use the version of 17 Sep 2026.

<details>
<summary><b>How to download the data again</b></summary>

1. **Reports:** download the Excel file from the portal link above and save it as `data/raw/personasdesaparecidas_2017_2025.xlsx`.
2. **Canton map:** open this address and save the result as `data/raw/geo/cantones_ecuador_inec.geojson` (it asks for simplified shapes):
   <https://services7.arcgis.com/iFGeGXTAJXnjq0YN/ArcGIS/rest/services/Cantones_del_Ecuador/FeatureServer/0/query?where=1%3D1&outFields=*&maxAllowableOffset=0.003&geometryPrecision=4&f=geojson>
3. **Population:** on the INEC page, download `1_TABULADOS_excel.zip` and copy `1_TABULADOS/3_CANTONAL/Tabulado_cantonal_2010-2035_rev2024.xlsx` to `data/raw/poblacion/`.

</details>

## Rebuild the data yourself

The tool already includes its data, so this step is optional. It is useful to check our work or to use a newer version of the reports.

```bash
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt

jupyter nbconvert --to notebook --execute --inplace notebooks/01_limpieza.ipynb
jupyter nbconvert --to notebook --execute --inplace notebooks/03_datos_visualizacion.ipynb
```

- **Notebook 01** converts the Excel file to CSV (this takes a few minutes the first time), cleans it, and writes `data/processed/personas_desaparecidas_limpio.csv`. No row is deleted: problems are only flagged.
- **Notebook 03** joins the clean table with the population and the map, and writes the four files in `prototipo/data/`.
- Both notebooks have `assert` checks: for example, no row can be lost, and every canton must exist in the map. We ran the whole pipeline again on another computer and got identical files.

## Privacy

The records describe real people, many of them teenagers. So the tool:

- shows only **totals by province or canton**, never individual cases or points on the map;
- shows numbers from 1 to 4 as **"< 5"**, and draws areas with fewer than 5 cases in grey;
- reads a file with only six fields per report (month, canton, sex, 5-year age group, status, days to resolution). No names, exact dates, coordinates, ethnicity or nationality.

The raw files in `data/raw/` are the public files from the Ministry and INEC, kept unchanged so that anyone can check the cleaning.

## Before you draw conclusions

- **Recent years look worse** because their cases have had less time to be solved. The tool uses Kaplan–Meier curves to compare years fairly.
- **Small places are unstable.** 41 of the 221 cantons have fewer than 20 reports; the map hatches them and gives a 95% interval for every rate.
- **The motive is only recorded once the person is found**, and several violent categories exist only from 2022 or 2023.
- **The place is where the report was registered**, not always where the person went missing.

More details are in [`DATA_DICTIONARY.md`](DATA_DICTIONARY.md).

## Credits

- Data: Ministerio del Interior del Ecuador (CC BY) and INEC.
- Libraries: [D3](https://d3js.org) 7.9.0, [topojson-server](https://github.com/topojson/topojson-server) 3.0.1 and [topojson-client](https://github.com/topojson/topojson-client) 3.1.0, all under the ISC license. They are included in `prototipo/lib/`.
