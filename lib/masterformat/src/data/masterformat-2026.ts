// Placeholder for the MasterFormat 2026 edition. CSI distributes 2026 through CSI Dynamic Standards
// rather than a PDF; export its number and title list to CSV under the firm's subscription, then run
//   python3 scripts/masterformat/build_masterformat_edition.py --edition 2026 --input <export.csv> \
//     --out lib/masterformat/src/data/masterformat-2026.ts --source-note "..."
// which replaces this file. Until then the edition is registered but reports loaded: false.
import type { MasterFormatEditionSource } from "../types";

export const edition: MasterFormatEditionSource = {
  id: "2026",
  label: "MasterFormat 2026",
  loaded: false,
  sourceNote:
    "Not imported. CSI reports 2,185 new and 617 reorganized listings versus 2020, concentrated in Divisions 32 and 34, with expansions in 28 and 31. Import the list from CSI Dynamic Standards to enable this edition.",
  divisions: {},
  reservedDivisions: [],
  counts: { level1: 0, level2: 0, level3: 0, level4: 0 },
  tsv: "",
};
