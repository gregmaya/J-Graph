# Everyday dwellings: provenance

Built by `python/samples/resplan.py` from the ResPlan dataset (https://github.com/m-agour/ResPlan).

## Inputs (SHA-256)

- `ResPlan.zip`: `f718de8865e51bbe93b49b584798e3c536ed6b4b8a5d32f01b56812f389aeb46`
- `resplan_utils.py`: `485c97b114d84189a95b7e11b82786d599e6e155167ed3942b0402388b250fd1`
- `split.json`: `7761df4ad4c860d7e89d1ef9c7004737cd407615b66ed9cde676d7087108c9a7`

## Licence

The repository's `LICENSE` grants the data (`ResPlan.pkl`, `split.json`, `croissant.json`) under
**CC BY 4.0**, and states that no licence is asserted over the spatial arrangements themselves (facts).
Note: the repository's `croissant.json` describes the separate Kaggle release (version 6) as
CC BY-NC-SA 4.0. These samples are built from the GitHub files only.

## Rules

- Spaces: ResPlan's strict `plan_to_graph` rooms; living areas merged into one; positions at each
  room's representative point. Labels: `Liv`, `Kit`, `Bed1`…, `Bath1`…, `Bal1`…, `Sto`, `St`.
- Exterior `X`: placed outside the plan, beyond the front door.
- Access links: `via_door`, `via_opening`, `direct`. A balcony with no door is reached through one
  window (a glazed door): from the living room, else the kitchen, else a bedroom. All other
  `via_window` links are visual links. `adjacency` is not used; `fallback` plans are skipped.
- Curation: augmented plans and upstream removals excluded; plans visited in sha1(id) order;
  kept if they have a front door, no fallback link, are connected by access and have 6–18 spaces;
  then spread round-robin over size (≤8, 9–11, ≥12 spaces) × (tree, rings).

## This build: 50 samples from 411 plans examined

- skipped 10: needed a fallback link
- skipped 8: not connected by access links
- skipped 2: outside 6–18 spaces

| Sample | Spaces | Access links | Rings |
|---|---:|---:|---:|
| resplan-09079 | 8 | 7 | 0 |
| resplan-16041 | 8 | 8 | 1 |
| resplan-06117 | 10 | 9 | 0 |
| resplan-12133 | 9 | 10 | 2 |
| resplan-14818 | 14 | 13 | 0 |
| resplan-14890 | 15 | 15 | 1 |
| resplan-11824 | 8 | 7 | 0 |
| resplan-14509 | 7 | 7 | 1 |
| resplan-08153 | 10 | 9 | 0 |
| resplan-05838 | 9 | 9 | 1 |
| resplan-00695 | 13 | 12 | 0 |
| resplan-05073 | 13 | 13 | 1 |
| resplan-15701 | 8 | 7 | 0 |
| resplan-04434 | 8 | 8 | 1 |
| resplan-14365 | 9 | 8 | 0 |
| resplan-03804 | 11 | 11 | 1 |
| resplan-13185 | 13 | 12 | 0 |
| resplan-01532 | 12 | 12 | 1 |
| resplan-15795 | 7 | 6 | 0 |
| resplan-02353 | 8 | 8 | 1 |
| resplan-13358 | 9 | 8 | 0 |
| resplan-08114 | 10 | 10 | 1 |
| resplan-01147 | 12 | 11 | 0 |
| resplan-01021 | 13 | 13 | 1 |
| resplan-01759 | 8 | 7 | 0 |
| resplan-14156 | 8 | 8 | 1 |
| resplan-09919 | 10 | 9 | 0 |
| resplan-02070 | 11 | 11 | 1 |
| resplan-01111 | 15 | 14 | 0 |
| resplan-01122 | 15 | 16 | 2 |
| resplan-07221 | 8 | 7 | 0 |
| resplan-01598 | 8 | 8 | 1 |
| resplan-12547 | 9 | 8 | 0 |
| resplan-07579 | 11 | 11 | 1 |
| resplan-08150 | 12 | 11 | 0 |
| resplan-16289 | 13 | 13 | 1 |
| resplan-06225 | 8 | 7 | 0 |
| resplan-16956 | 8 | 8 | 1 |
| resplan-02077 | 9 | 8 | 0 |
| resplan-11487 | 9 | 9 | 1 |
| resplan-09522 | 13 | 12 | 0 |
| resplan-11605 | 13 | 13 | 1 |
| resplan-06390 | 6 | 5 | 0 |
| resplan-07300 | 8 | 8 | 1 |
| resplan-02796 | 10 | 9 | 0 |
| resplan-05158 | 9 | 9 | 1 |
| resplan-13186 | 13 | 12 | 0 |
| resplan-12263 | 13 | 13 | 1 |
| resplan-02874 | 8 | 7 | 0 |
| resplan-04300 | 8 | 8 | 1 |
