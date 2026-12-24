# [Tenancy Clock](https://coolcode.ca/tenancyclock/)

By Jeffrey Dyer

How long do Ontario tenants and landlords wait for a first hearing? Compare application types and explore monthly counts of published orders.

<!-- coolcode:guide -->
Compare L1 and L9 applications in the same quarter. Read the order counts separately because one dispute may produce several published records.
<!-- /coolcode:guide -->

## Sources and interpretation

Checked December 24, 2026

**Final-order catalogue.** The [Ontario LTB Order Catalogue](https://data.ontario.ca/dataset/ltb-order-catalogue) provides monthly updates with a two- to three-month delay. Contains information licensed under the [Open Government Licence – Ontario](https://www.ontario.ca/page/open-government-licence-ontario). Historical orders back to 2021 are being added in phases.

The first capture contains **64,734 in-range rows** for January to August 2026. Of these, 31,732 are coded L1 alone. Use the bilingual header's Order Date field. One embedded secondary header used a different label for that column, and one entry lay outside 2026. Both were excluded. Confirm the date definition before measuring policy effects. Counts describe rows. Revisions, reviews and multiple orders may concern one case. Confidential orders are omitted and later changes may be absent. These counts cannot measure executed evictions, filings or unique households.

Monthly counts use exact application codes. L1 concerns non-payment eviction and rent collection. L9 seeks rent collection. L2, L4 and T2 are separate groups. Other includes combinations and all remaining codes. The collector handles the CSV in memory, discards all personal fields and never follows an order link. It refuses a monthly cell under 20. Never commit or log raw data.

**Time to first hearing.** [Tribunals Ontario, Average Days to First Hearing](https://tribunalsontario.ca/en/about/open-data/), © King's Printer for Ontario. The first edition covers 14 quarters from January 2023 to June 2026, with 28 observations for L1 and L9. These are published provincial statistics, separate from the catalogue. The L1 mean for April–June 2026 was 49.5 days, with 0.27% within the 25-business-day standard. The workbook percentage is stored as a fraction. The two series have different populations. Do not join individual orders to hearings or combine quarterly means without weights. No workbook is redistributed.

## Expand or customize

The expanded December 24 capture covers 28 workbooks and 135 observations across 14 quarters. In the other-applications workbook the selected rows L2, L4, L5, L10, T1, T2, T5 and T6 use a 30-business-day standard. L1 and L9 use 25 business days. Use the publisher’s Average Days to First Hearing directory, even where recent workbook filenames abbreviate the title differently. The clock starts when an application is processed. Keep missing form rows as gaps and blank percentages unavailable. Do not infer an exact number of hearings from a rounded rate or combine different service standards.

Run `python3 collect.py` monthly with Python 3.10+ and curl. The collector discovers the paired quarterly workbooks and exact full-year CSV labels, retains each year's in-range records separately and hashes the sources. A future matching annual resource must pass the same column, small-group and date checks. Changed resource names, mixed years, revised standards, missing months or overlapping annual resources require review. The initial catalogue snapshot covers January–August 2026 and was published with a full-year filename label. The archive stores no names, addresses or case links. Generated CSV files contain aggregates only.

Run `python3 build.py` offline to verify current.json against its edition checksum and write web/data.js, web/hearings.csv and web/orders.csv. The browser reads the newest successfully checked edition. Previous editions remain in the project root and successful checks in checks/. To expand, add reviewed single-form keys in collect.py and build.py and corresponding plain-language labels in web/app.js. Verify by comparing the original provincial row against its selection in the quarter chart. Rebuild and publish only after the checks and browser preview pass.


## Expand or customize

The website runs locally in the visitor's browser. Public files live in web/. The site's shared navigation and anonymous aggregate counters receive no selected values. The [public dataset](https://coolcode.ca/tenancyclock/data.json) is a JSON export of the same values used for the display. See [the last successful check](https://coolcode.ca/tenancyclock/status.json) for the UTC check time. Observation dates and report editions are separate.

Use Python 3.12 on Linux with curl, zoneinfo, Node 24 and the packages in requirements.txt if present. From a clean checkout run the following commands.

```sh
if test -f requirements.txt; then python3 -m pip install -r requirements.txt; fi
python3 scripts/sources.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

For an offline build use the committed evidence and run only python3 scripts/build.py. To add a source, extend the appropriate parser and its domain checks, register a new program in collection.json if necessary, and update build.py and web/app.js to handle both the older and expanded data. Run scripts/sources.py to validate the extraction and rebuild the export. Do not edit saved editions. Review new classifications and suppression flags, inspect the diff, run the tests and commit the validated data with the code.

The refresh workflow checks weekly at the UTC schedule in .github/workflows/refresh.yml. Its manual dispatch repeats the same check. Each validated run adds a dated receipt in checks/. An unrecognized edition, download error or failed test stops the workflow before the archive commit or Pages upload. The separate guard covers the collector and its own schedule. Update the hub operations inventory alongside any schedule change. Push main for GitHub Pages with Actions as the source. PRs only build and check. Never commit dist/.
