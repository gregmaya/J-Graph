# Metro networks: provenance

Built by `python/samples/metros.py` from Wikidata (CC0), one snapshot per city, read through the
entity API: a walk from the root station along adjacent-station (P197) links, following only stations
on a listed line. Statements with an end time (P582) or deprecated rank are ignored.

## Inputs (SHA-256)

- `madrid.json`: `efb49800589598edf851cfd46773953e00746d33383fe28c5c04d6a5eeae0d70`

## Rules

- Lines: listed by hand per network (`CITIES` in the script); national rail, light rail and lines
  not yet open stay out.
- Stations: on at least one listed line, not closed, with coordinates; only the connected network.
- Station links: Wikidata's adjacent station (P197), along a listed line (its qualifier, or a line
  both stations serve). A link recorded in one direction only is kept.
- Line links: two lines are linked when a station serves both.
- Positions: stations at their coordinates (Web Mercator); a line at its station farthest from the
  root station (usually a terminus). Background: our own drawing of the lines in their Wikidata colours (P465).

## This build

### Madrid Metro

- `metro-madrid-stations`: 242 spaces, 277 links.
- `metro-madrid-lines`: 13 spaces, 45 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 0 adjacencies recorded one way only (kept); not connected to the network, left out: none.
