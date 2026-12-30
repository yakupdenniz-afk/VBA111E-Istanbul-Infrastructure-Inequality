# Infrastructure Disruptions and Socioeconomic Inequality in Istanbul

VBA111E Introduction to Data Science, Istanbul Technical University, Fall 2026
Team: Beril Sıla Topak, Yakup Deniz, Kerem Şahin

We study whether electricity and water outages in Istanbul's 39 districts are longer or more frequent in districts with a lower socioeconomic status (TÜİK SES-2023).

## What is in this repository

| Folder or file | Contents |
|---|---|
| `analysis/01_raw_data/` | Raw data: electricity outages of BEDAŞ (CK Boğaziçi, European side) and AYEDAŞ (Asian side), January to June 2026; İSKİ water outages, May 2022 to February 2024; Istanbul district borders |
| `analysis/02_processed_data/` | Cleaned datasets and result tables, all written by the notebook |
| `analysis/03_analysis/` | The analysis notebook (Sections 1 to 10) |
| `analysis/04_figures/` | Figures used in the presentation (300 DPI) |
| `server.py`, `public/` | Web portal (interactive maps, charts and the Extra Analyses tab) |
| `scripts/` | Portal helper scripts (Excel to JSON conversion, checks) |

## Run the analysis notebook

```
cd analysis
python3 -m pip install -r requirements.txt
cd 03_analysis
python3 -m notebook VBA111E_Istanbul_Infrastructure_Inequality_Analysis.ipynb
```

Then choose **Kernel → Restart & Run All**. The notebook reads `../01_raw_data`, writes to `../02_processed_data` and `../04_figures`, and runs in under a minute.

Section 9A is the basic model. Section 9B is the improved model, with a train / validation / test split, a baseline and two changes; both are scored with MSE and MAE.

To try the model on another district, change `district_name` in cell 9B.8 and run that cell again.

## Run the web portal

```
python3 -m pip install -r requirements.txt
python3 server.py
```

Open http://127.0.0.1:8050/ in a browser. The portal needs an internet connection for map tiles and chart libraries.

Tab 5 (Extra Analyses) reads `public/data/extra_analyses.json`. After running the notebook again, copy `analysis/02_processed_data/portal_extra_analyses.json` to that path.

## Data sources

- İBB Open Data Portal (data.ibb.gov.tr): electricity outage records (BEDAŞ, AYEDAŞ) and İSKİ water outage records
- TÜİK: SES-2023 district scores (cip.tuik.gov.tr) and 2025 ADNKS district populations
- Ministry of Industry and Technology: SEGE-2022 district development ranking
- District borders: © OpenStreetMap contributors (ODbL), via github.com/ozanyerli/istanbul-districts-geojson
