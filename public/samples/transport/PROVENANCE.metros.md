# Metro networks: provenance

Built by `python/samples/metros.py` from Wikidata (CC0), one snapshot per city, read through the
entity API: a walk from the root station along adjacent-station (P197) links, following only stations
on a listed line. Statements with an end time (P582) or deprecated rank are ignored.

## Inputs (SHA-256)

- `glasgow.json`: `acbc8fc7c99751d4ab2a4db381c04893af636f634df48942a868f4cca7a017b2`
- `mexico.json`: `5641051949d75ce36b84695db892e4685e3dcce2542701de398f9e3ad447c247`
- `madrid.json`: `efb49800589598edf851cfd46773953e00746d33383fe28c5c04d6a5eeae0d70`
- `london.json`: `750afff59a2e3d20f8ce3cfb49c1dc434f46639c4e82090dc470743a71b50a78`
- `paris.json`: `80958f6d4b16ab241a3f01228934ed8b921f9ad4a7faf603718d19e7a1c97334`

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

### Glasgow Subway

- `metro-glasgow-stations`: 15 spaces, 15 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 0 adjacencies recorded one way only (kept); not connected to the network, left out: none.

### Mexico City Metro

- `metro-mexico-stations`: 165 spaces, 185 links.
- `metro-mexico-lines`: 12 spaces, 35 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 1 adjacencies recorded one way only (kept); not connected to the network, left out: none.

### Madrid Metro

- `metro-madrid-stations`: 242 spaces, 277 links.
- `metro-madrid-lines`: 13 spaces, 45 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 0 adjacencies recorded one way only (kept); not connected to the network, left out: none.

### London Underground

- `metro-london-stations`: 272 spaces, 312 links.
- `metro-london-lines`: 11 spaces, 48 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 0 adjacencies recorded one way only (kept); not connected to the network, left out: none.

### Paris Métro

- `metro-paris-stations`: 332 spaces, 394 links.
- `metro-paris-lines`: 16 spaces, 79 links.
  - Coverage: closed stations skipped: none; not yet open, skipped: none; 0 without coordinates (none); 0 adjacencies recorded one way only (kept); not connected to the network, left out: Nanterre La Folie.
