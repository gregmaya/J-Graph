# Denmark: provenance

Built by `python/samples/denmark.py` from geoBoundaries gbOpen (Denmark, ADM1 regions and ADM2
municipalities; boundary year 2018, built Dec 2023 from Wikimedia Commons; public domain):
https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/DNK/ADM2/ and …/ADM1/. Neighbouring countries: Natural Earth (public domain).

Cite: Runfola, D. et al. (2020) geoBoundaries: A global database of political administrative
boundaries. PLoS ONE 15(4): e0231866.

## Inputs (SHA-256)

- `geoBoundaries-DNK-ADM1.geojson`: `5aedd6ecb225af8b5bbfac416e7024d15255b4bbdb884d1d8e77b8b4a58baca9`
- `geoBoundaries-DNK-ADM2.geojson`: `3da1348ab3c9149593ef5384d5b5819373b34481bd67d5bcf2a9af8bbf079eed`

## Rules

- Municipalities are spaces; two are linked (access) when they share a stretch of land border.
  geoBoundaries is simplified and leaves small gaps on some land borders (Struer–Thisted, ~250 m),
  so both shapes are grown by 0.005°; real straits (the Little Belt, Fanø, Mors) stay unlinked.
- Parts separated by water are joined by visual links: repeatedly, the two closest municipalities
  in different parts (real positions, Web Mercator distance) until the map is one piece.
- Regions (groups): the region containing each municipality's representative point.
- Labels: three letters; see `LABEL` in the script for the ones that needed choosing.

## This build

- `denmark-municipalities`: 98 spaces, 189 access links, 10 visual links.
- Sea crossings: BOR–TAR, ESB–FAN, FCA–MID, FHV–LAE, GUL–VOR, LAN–LOL, LAN–SVE, MOR–THI, ODD–SAM, SVE–AER.
