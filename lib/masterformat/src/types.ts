/** Edition identifiers the library knows how to register. */
export type MasterFormatEditionId = "2018" | "2026";

/** Shape of a generated edition data module (see scripts/masterformat/build_masterformat_edition.py). */
export interface MasterFormatEditionSource {
  id: MasterFormatEditionId;
  label: string;
  /** False for a registered edition whose number list has not been imported yet. */
  loaded: boolean;
  sourceNote: string;
  /** Division number to title, for the divisions present in the list. */
  divisions: Record<string, string>;
  reservedDivisions: string[];
  counts: { level1: number; level2: number; level3: number; level4: number };
  /** One section per line: number, tab, title. Empty when not loaded. */
  tsv: string;
}

export type MasterFormatLevel = 1 | 2 | 3 | 4;

export interface MasterFormatSection {
  number: string;
  title: string;
  level: MasterFormatLevel;
  /** Two-digit division number. */
  division: string;
  /** The next number up the hierarchy, or null for a division. */
  parent: string | null;
}

export interface MasterFormatEditionInfo {
  id: MasterFormatEditionId;
  label: string;
  loaded: boolean;
  sourceNote: string;
  sectionCount: number;
  divisionCount: number;
  counts: MasterFormatEditionSource["counts"];
}

/**
 * How a line item's code relates to the edition's list.
 *  exact: the number is in the list.
 *  division_placeholder: a "NN 00 00" division-level allowance; acceptable at Class 5/4.
 *  rolled_up: the number is not listed, but a parent (Level 2 or 3) is; the line reports under it.
 *  unrecognized: well-formed, but neither the number nor any parent below the division is listed.
 *  malformed: not a MasterFormat-shaped number at all.
 */
export type CodingStatus = "exact" | "division_placeholder" | "rolled_up" | "unrecognized" | "malformed";

export interface CodeClassification {
  input: string;
  code: string | null;
  status: CodingStatus;
  section: MasterFormatSection | null;
  /** The section the line is reported under: itself when exact, else the nearest listed ancestor. */
  reportsUnder: MasterFormatSection | null;
  division: { number: string; title: string } | null;
  message: string;
}

export interface SectionApproval {
  revision: number;
  actor: string;
  parts: { code: string; points: number; grade: string; evidence: string }[];
}
export interface RollupLineInput {
  sectionApproval?: SectionApproval;
  allocation?: { parentId: number | string; parentCode: string; parentCost: number; sharePct: number; evidence?: string; approval?: string };
  id: number | string;
  csiCode: string;
  csiDivision?: string;
  description: string;
  extendedCost: number;
  confidenceGrade?: string;
  quantity?: number;
  unit?: string;
  unitCost?: number;
  sourceRef?: string;
}

export interface RollupLine extends RollupLineInput {
  classification: CodeClassification;
}

export interface RollupSectionNode {
  number: string;
  title: string;
  level: MasterFormatLevel;
  subtotal: number;
  itemCount: number;
  lines: RollupLine[];
}

export interface RollupDivisionNode {
  number: string;
  title: string;
  subtotal: number;
  sharePct: number;
  itemCount: number;
  sections: RollupSectionNode[];
}

export interface MasterFormatRollup {
  edition: MasterFormatEditionInfo;
  directCostSubtotal: number;
  divisions: RollupDivisionNode[];
  counts: Record<CodingStatus, number>;
  /** Lines that could not be placed in any listed division. */
  unplaced: RollupLine[];
}
