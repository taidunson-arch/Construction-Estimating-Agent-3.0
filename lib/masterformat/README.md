# @workspace/masterformat

Deterministic MasterFormat number and title reference used by the estimating engines, the
workbook and Basis of Estimate exports, the A10 auditor's coding check, and the line-item
code lookup in the app. Pure functions over a static list; no AI and no network.

## Editions

| Edition | Status | Source |
| --- | --- | --- |
| 2018 | loaded, 8,643 numbers across 34 divisions (01 to 49; Division 00 is not in the source document) | CSI Master List of Numbers, Titles, and Explanations PDF, parsed by `scripts/masterformat/build_masterformat_edition.py` |
| 2026 | registered, not loaded | CSI publishes 2026 through CSI Dynamic Standards only. Export the number and title list to CSV under the firm's subscription and run the same script with `--edition 2026`. |

Every caller takes an edition id, so once the 2026 module is generated the option works end to
end with no code change: `?format=masterformat&edition=2026` on the exports, `--masterformat 2026`
on the headless runner, and the edition selector in the app.

## Licensing

MasterFormat numbers and titles are the property of the Construction Specifications Institute
and Construction Specifications Canada. The generated data modules under `src/data/` are held
for the firm's own licensed use inside this tool. Do not redistribute them outside that license,
and check the subscription terms before sharing this repository beyond the firm.

## API

- `normalizeCode("033053")` → `"03 30 53"`; `levelOf`, `parentCode`, `ancestors`.
- `lookup(code, edition)` → the section or null. `searchSections(query, edition, { division, limit })` for number-prefix or title search.
- `classifyCode(code, edition, csiDivision?)` → `exact`, `division_placeholder`, `rolled_up`, `unrecognized` or `malformed`, with the section the line reports under.
- `buildMasterFormatRollup(items, edition)` → Division → Level 2 section → lines, with subtotals, shares and status counts.
- `listEditions()`, `listDivisions(edition)`, `divisionTitle`, `divisionLabel`.
