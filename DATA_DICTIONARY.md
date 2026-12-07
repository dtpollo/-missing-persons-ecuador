# Data Dictionary

This file describes every column used in the project. Column names are in Spanish, as in the source.

There are three tables:

1. **Source table**: 26 columns published by the Ministry of the Interior.
2. **Clean table** (`data/processed/personas_desaparecidas_limpio.csv`): the 26 source columns, cleaned, plus 16 new columns.
3. **Prototype tables** (`prototipo/data/`): small files that the visualization reads, including the population of each canton.

Each row of the source and clean tables is **one person reported missing** whose case was assigned to a prosecutor for the presumed crime of involuntary disappearance. There are 75,764 rows (version of 17 Sep 2026).

## 1. Source columns (26)

In the raw file, missing values are written as the words `NO_APLICA` ("does not apply") or `SIN_DATO` ("no data"). The clean table turns them into real empty values. "Missing" below gives the count in the clean table.

| Column | Type | Meaning | Missing | Notes |
|---|---|---|---|---|
| `fecha_desaparicion` | date | Date the person went missing | 0 | 1 Jan 2017 to 31 Dec 2025 |
| `fecha_denuncia` | date | Date the report was filed | 1 | |
| `fecha_conocimiento` | date | Date the police learned of the case | 68,224 | Recorded only from 2025 |
| `zona` | text | Police zone (9 values) | 0 | |
| `distrito` | text | Police district (140 values) | 0 | |
| `circuito` | text | Police circuit (977 values) | 0 | |
| `subcircuito` | text | Police sub-circuit (1,665 values) | 0 | |
| `codigo_provincia` | text | Province code, 2 digits (`09` = Guayas) | 0 | Keep as text: the leading zero matters |
| `provincia` | text | Province name (24 values) | 0 | Cleaned: no accents, `STO DGO` written in full |
| `codigo_canton` | text | Canton code, 4 digits (`0901` = Guayaquil) | 0 | Use it for joins: two names (BOLÍVAR, OLMEDO) exist in two provinces |
| `canton` | text | Canton name (219 values) | 0 | |
| `latitud_desaparicion` | number | Latitude of the place of disappearance | 0 | Raw file uses a decimal comma. Many points repeat (up to 247 times): probably a police unit, not the real place |
| `longitud_desaparicion` | number | Longitude of the place of disappearance | 0 | Same as above |
| `sexo` | text | `HOMBRE` (man) or `MUJER` (woman) | 0 | |
| `nacionalidad` | text | Nationality (38 values) | 249 | 96.9 % Ecuadorian |
| `edad` | integer | Age in years | 5 | 0 to 111 |
| `rango_edad` | text | Age range: `NIÑOS(AS)` 0–11, `ADOLESCENTES` 12–17, `ADULTO` 18–64, `ADULTO MAYOR` 65+ | 5 | Matches `edad` in 100 % of rows |
| `etnia` | text | Self-identified ethnicity (8 values) | 205 | Not used in the prototype |
| `fecha_localizacion` | date | Date the person was found | 2,508 | Empty for open cases. Raw file uses `/` instead of `-` |
| `latitud_localizacion` | number | Latitude where the person was found | 68,980 | Recorded only from 2025 |
| `longitud_localizacion` | number | Longitude where the person was found | 68,980 | Recorded only from 2025 |
| `provincia_localizacion` | text | Province where the person was found | 68,988 | Recorded only from 2025 |
| `situacion_actual` | text | Current status: `ENCONTRADO` (found alive), `FALLECIDO` (found dead), `DESAPARECIDO` (still missing) | 0 | 70,649 / 2,608 / 2,507 |
| `motivo_desaparicion` | text | Broad motive (12 values) | 2,507 | **Only recorded once the person is found**: empty for every open case |
| `motivacion_desaparicion_observada` | text | Detailed motive (54 values) | 2,507 | Same as above. Some categories appear only from 2022 or 2023 |
| `estado_desaparecido` | text | Case type: voluntary, involuntary, lost (`EXTRAVÍO`) or under investigation | 0 | Every open case is `EN INVESTIGACIÓN` |

## 2. New columns in the clean table (16)

Made by `notebooks/01_limpieza.ipynb`. No row is deleted: problems are **marked**, not removed.

**Derived columns**

| Column | Type | Meaning |
|---|---|---|
| `anio` | integer | Year of disappearance |
| `mes` | text | Month of disappearance (`2024-01`) |
| `grupo_edad` | text | 5-year age group: `0 a 4`, `5 a 9`, …, `80 a 84`, `85 o más` (85 or more) |
| `dias_hasta_denuncia` | integer | Days from disappearance to report |
| `localizado` | true/false | The person was found, alive or dead |
| `dias_hasta_localizacion` | integer | Days from disappearance to being found. Empty for open cases |
| `dias_seguimiento` | integer | Days from disappearance to the data publication date (17 Sep 2026). This is how long an open case has been observed. Minimum: 260 days |
| `causa_violenta` | true/false | The detailed motive is violent or criminal: murder, homicide, femicide, contract killing, organized crime groups, kidnapping, extortion, human trafficking, migrant smuggling, sexual abuse, rape, robbery with scopolamine. Always false for open cases, because they have no motive |
| `cambio_provincia` | true/false | The person was found in a different province (data only from 2025) |
| `duplicado_exacto` | true/false | The row is identical to another row (324 rows). Kept: they may be different people reported together, such as siblings |

**Quality flags** (true means a problem was found)

| Column | Problem | Rows |
|---|---|---|
| `err_denuncia_antes` | Report date is before the disappearance date | 14 |
| `err_conocimiento_antes` | Police knowledge date is before the report date | 74 |
| `err_fecha_futura` | Police knowledge date is after the publication date | 1 |
| `err_coord_fuera` | Coordinates fall outside Ecuador | 0 |
| `err_fallecido_inconsistente` | `situacion_actual` and `motivo_desaparicion` disagree about death | 65 |
| `err_sin_fecha_localizacion` | Case is marked as found but has no date found | 1 |

## 3. Prototype tables

Made by `notebooks/03_datos_visualizacion.ipynb`.

### `prototipo/data/casos.csv`

One row per report (75,764 rows), with only what the views need. Short column names keep the file small (1.9 MB).

| Column | Meaning | Values |
|---|---|---|
| `m` | Month of disappearance as a number | 0 = Jan 2017 … 107 = Dec 2025 |
| `p` | Province code | `01` … `24` |
| `c` | Canton code | 4 digits |
| `s` | Sex | `H` man, `M` woman |
| `e` | 5-year age group as a number | 0 = "0 a 4" … 17 = "85 o más"; empty if age is unknown (5 rows) |
| `v` | Violent or criminal cause | 1 yes, 0 no |
| `st` | Current status | `E` found alive, `F` found dead, `D` still missing |
| `d` | Days until found; for open cases, days observed so far | empty in 1 row (found, but no date) |
| `ev` | Was the person found? | 1 found (alive or dead), 0 still missing (censored) |

`d` and `ev` are the input of the Kaplan-Meier curve: a found person is an *event* at day `d`, and an open case is *censored* at day `d`.

### `prototipo/data/cantones.geojson`

INEC 2012 canton boundaries (224 shapes) with two properties: `cod` (4-digit canton code) and `prov` (2-digit province code). Two changes from the source:

- La Concordia is coded `0808` (Esmeraldas) in the 2012 map, but `2302` (Santo Domingo de los Tsáchilas) in the case data, because it changed province later. It is recoded to `2302`.
- The outer ring of each shape is reversed when needed, because D3 expects the opposite winding order from standard GeoJSON.

The three undefined zones (`9001`, `9003`, `9004`) have no cases and are drawn in grey.

### `prototipo/data/poblacion.csv`

Population of each canton by year, used to compute rates per 100,000 people. One row per canton (221 rows).

| Column | Meaning |
|---|---|
| `c` | Canton code, 4 digits |
| `y2017` … `y2025` | Population on 30 June of that year (INEC estimate, revision 2024) |

The INEC table has no canton codes, only names, so notebook 03 joins it by province and name (without accents or capitals). The only different name is "Distrito Metropolitano de Quito", which is Quito (`1701`). The notebook checks that all 221 cantons get a population and that the cantons of each province add up to the province total.

**How the tool computes a rate:** each month of the selected period adds one twelfth of that year's population ("person-years"). The rate is `cases / person-years × 100,000`, so it is always "per 100,000 people per year", for any period. The 95 % confidence interval assumes that the number of cases follows a Poisson distribution (Byar's approximation).

### `prototipo/data/meta.json`

Labels for the interface: data source and publication date, the 108 month labels (`ene 2017` …), the 18 age group labels, and the names of the 24 provinces and 221 cantons (with accents).
