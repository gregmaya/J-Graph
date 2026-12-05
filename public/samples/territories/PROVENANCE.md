# Territories: provenance

Built by `python/samples/territories.py` from Natural Earth (public domain),
downloaded from https://github.com/nvkelso/natural-earth-vector (`geojson/`).

## Inputs (SHA-256)

- `ne_10m_admin_1_states_provinces.geojson`: `22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5`
- `ne_50m_admin_0_countries.geojson`: `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`

## Rules

- Regions are spaces; two are linked when they share a stretch of land border
  (both shapes grown by a small tolerance; a point contact is not a link).
- Positions: each region's representative point (largest part), Web Mercator fitted to the bounds.
- Background: our own drawing; sea, neighbouring land, and the regions.
- Natural Earth is simplified (1:10m for provinces and departments, 1:50m for countries): a very
  short real border can be missed (e.g. Bogotá also touches Huila in Sumapaz).

## This build

- `spain-provinces`: 47 spaces, 110 links. Islands, Ceuta and Melilla left out (ES-CE, ES-GC, ES-ML, ES-PM, ES-TF); dropped as unconnected: none.
- `spain-communities`: 15 spaces, 29 links. Communities are unions of their mainland provinces.
- `colombia-departments`: 32 spaces, 71 links. No land border, left out: SAP (San Andrés y Providencia). Natural Earth gives Bogotá Cundinamarca's code; here it is DC.
- `europe-countries`: 43 spaces, 86 links. No land border, left out: AX (Åland), FO (Faeroe Is.), GG (Guernsey), IM (Isle of Man), IS (Iceland), JE (Jersey), MT (Malta). Map clipped to 25°W–45°E, 34°N–71.5°N; Russia appears as its European part.
