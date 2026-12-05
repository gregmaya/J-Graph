# Relational networks: provenance

Built by `python/samples/relational.py` from the datasets that ship with NetworkX.

- Florentine families (marriages): Padgett and Ansell (1993), American Journal of Sociology 98(6).
- Zachary's karate club: Zachary (1977), Journal of Anthropological Research 33(4). Factions from
  the `club` attribute NetworkX records.
- Les Misérables (co-appearance): Knuth (1993), The Stanford GraphBase.

These are research datasets published with the papers and freely redistributed for teaching and
research; they are credited in every sample, export and on the home page.

## Rules

- People, families or characters are spaces; a relation is an access link.
- No background: positions are a seeded spring layout (NetworkX), scaled to 1000 × 760 px.
  They carry no meaning; drag them freely.
- Florentine families and the karate club come with two scenarios, the same graph read from two
  rivals, ready to compare.
