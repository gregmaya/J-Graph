# Territories: provenance

Built by `python/samples/territories.py` from Natural Earth (public domain),
downloaded from https://github.com/nvkelso/natural-earth-vector (`geojson/`).

## Inputs (SHA-256)

- `ne_10m_admin_1_states_provinces.geojson`: `22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5`
- `ne_50m_admin_0_countries.geojson`: `3e458fc036ad0a66411f2c1e6cac49c5d7bfb81cb1123bc513b22511a2b7fdeb`

## Rules

- Regions are spaces; two are linked (access) when they share a stretch of land border
  (both shapes grown by a small tolerance; a point contact is not a link).
- Parts of the map separated by water are joined by visual links (sea crossings): repeatedly, the
  two closest regions in different parts (real positions, Web Mercator distance) until one piece.
- Far-off islands are drawn in an inset (Canaries, San Andrés); their links use the real positions.
- Positions: each region's representative point (largest part), Web Mercator fitted to the bounds.
- Background: our own drawing; sea, neighbouring land, and the regions.
- Natural Earth is simplified (1:10m for provinces and departments, 1:50m for countries): a very
  short real border can be missed (e.g. Bogotá also touches Huila in Sumapaz).

## This build

- `spain-provinces`: 52 spaces, 115 links. Sea crossings (visual links): A–PM, AL–ML, CA–CE, CA–GC, GC–TF.
- `spain-communities`: 19 spaces, 33 links. Sea crossings (visual links): AN–CE, AN–CN, AN–ML, IB–VC.
- `colombia-departments`: 33 spaces, 72 links. Sea crossings (visual links): BOL–SAP. Natural Earth gives Bogotá Cundinamarca's code; here it is DC.
- `europe-countries`: 50 spaces, 94 links. Sea crossings (visual links): AX–SE, FO–GB, FO–IS, FR–GB, FR–JE, GB–IM, GG–JE, IT–MT. Map clipped to 25°W–45°E, 34°N–71.5°N; Russia appears as its European part.
