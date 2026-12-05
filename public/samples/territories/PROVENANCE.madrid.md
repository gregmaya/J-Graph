# Madrid: provenance

Built by `python/samples/madrid.py` from the Ayuntamiento de Madrid's open data,
dataset *Límites administrativos actuales* (CC BY 4.0), TopoJSON downloads:
https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/LIMITES_ADMINISTRATIVOS/Barrios/TopoJSON/Barrios.json and …/Distritos/TopoJSON/Distritos.json.

## Inputs (SHA-256)

- `Barrios.topo.json`: `92a16bbe7c790cb53650ed538aae68fb82da5ec8ac249c400dd2503925920ac7`
- `Distritos.topo.json`: `b2082936d7c8c051824d2c1a2aefeb1fdfda94f71b308f6b75c385f01707c616`

## Rules

- Areas are spaces; two are linked when they share a border arc in the TopoJSON (exact; corners don't count).
- Positions: each area's representative point; Web Mercator fitted to the city's bounds.
- Background: our own drawing (barrios in grey, district borders darker).

## This build

- `madrid-districts`: 21 spaces, 45 links.
- `madrid-barrios`: 131 spaces, 324 links.
