#!/usr/bin/env python3
"""
Build a MasterFormat edition data module for lib/masterformat from a licensed source.

Two inputs are accepted:

  1. The text of CSI's "Master List of Numbers, Titles, and Explanations" PDF, extracted with
       pdftotext -layout <masterformat.pdf> masterformat.txt
     This is how the 2018 edition in this repository was produced.

  2. A CSV with two columns, number and title (header row optional), for example an export
     from CSI Dynamic Standards for the 2026 edition:
       03 30 53,Miscellaneous Cast-in-Place Concrete

Usage:
  python3 build_masterformat_edition.py --edition 2018 --source-note "..." --input masterformat.txt \
      --out ../../lib/masterformat/src/data/masterformat-2018.ts

The output is a TypeScript module exporting the edition as a tab-separated string, parsed lazily
by lib/masterformat. Numbers and titles are the property of CSI and CSC; keep the data inside the
firm's licensed use.
"""
import argparse, csv, datetime, re, sys

# Canonical division titles for the 2004-numbering family (Divisions 00-49). Used for Level 1 rows
# and as the fallback when a source file wraps a division heading across lines.
DIVISIONS = {
    "00": "Procurement and Contracting Requirements", "01": "General Requirements", "02": "Existing Conditions",
    "03": "Concrete", "04": "Masonry", "05": "Metals", "06": "Wood, Plastics, and Composites",
    "07": "Thermal and Moisture Protection", "08": "Openings", "09": "Finishes", "10": "Specialties",
    "11": "Equipment", "12": "Furnishings", "13": "Special Construction", "14": "Conveying Equipment",
    "21": "Fire Suppression", "22": "Plumbing", "23": "Heating, Ventilating, and Air Conditioning (HVAC)",
    "25": "Integrated Automation", "26": "Electrical", "27": "Communications", "28": "Electronic Safety and Security",
    "31": "Earthwork", "32": "Exterior Improvements", "33": "Utilities", "34": "Transportation",
    "35": "Waterway and Marine Construction", "40": "Process Interconnections",
    "41": "Material Processing and Handling Equipment", "42": "Process Heating, Cooling, and Drying Equipment",
    "43": "Process Gas and Liquid Handling, Purification, and Storage Equipment",
    "44": "Pollution and Waste Control Equipment", "45": "Industry-Specific Manufacturing Equipment",
    "46": "Water and Wastewater Equipment", "48": "Electrical Power Generation",
}
RESERVED = {f"{n:02d}" for n in list(range(15, 21)) + [24, 29, 30, 36, 37, 38, 39, 47, 49]}

ENTRY = re.compile(r'^(\s{0,3})(\d\d \d\d \d\d(?:\.\d\d)?)(\s+)(\S.*)$')
RANGE = re.compile(r'^to (\d\d \d\d \d\d)\s+(.*)$')
KEYWORDS = re.compile(r'^(Includes|May Include|See Also|See|Notes?|Alternate Terms?|Alternate|Terms|May be used|Section title)\b', re.I)
INDEX_START = re.compile(r'^\s*KEYWORD INDEX\s*$')

def parse_pdf_text(path):
    lines = open(path, encoding='utf-8').read().split('\n')
    end = len(lines)
    for i, l in enumerate(lines):
        if INDEX_START.match(l):
            end = i
            break
    entries = {}
    order = []
    i = 0
    while i < end:
        m = ENTRY.match(lines[i])
        if not m:
            i += 1
            continue
        num, rest = m.group(2), m.group(4)
        title_col = len(m.group(1)) + len(num) + len(m.group(3))
        title = re.split(r'\s{3,}', rest)[0].strip()
        j = i + 1
        while j < end:
            nxt = lines[j]
            txt = nxt.strip()
            if not txt or ENTRY.match(nxt) or re.match(r'^\s*\d\d \d\d \d\d', nxt) or KEYWORDS.match(txt):
                break
            lead = len(nxt) - len(nxt.lstrip())
            if abs(lead - title_col) <= 1 and re.match(r'^[A-Za-z(]', txt) and not re.search(r'\s{3,}', txt) and len(txt) < 60 and not txt.endswith('.'):
                title += ' ' + txt
                j += 1
                continue
            break
        rm = RANGE.match(title)
        if rm:
            title = f"{rm.group(2).strip()} ({num} to {rm.group(1)})"
        if num not in entries:
            entries[num] = title
            order.append(num)
        elif len(title) > len(entries[num]) and entries[num] in title:
            entries[num] = title
        i = j
    return [(n, entries[n]) for n in order]

def parse_csv(path):
    out = []
    with open(path, newline='', encoding='utf-8') as f:
        for row in csv.reader(f):
            if len(row) < 2:
                continue
            num = re.sub(r'\s+', ' ', row[0].strip())
            if not re.match(r'^\d\d \d\d \d\d(\.\d\d)?$', num):
                continue
            out.append((num, row[1].strip()))
    return out

def level(n):
    return 4 if '.' in n else (1 if n.endswith(' 00 00') else (2 if n.endswith(' 00') else 3))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--edition', required=True)
    ap.add_argument('--input', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--source-note', default='')
    a = ap.parse_args()
    rows = parse_csv(a.input) if a.input.lower().endswith('.csv') else parse_pdf_text(a.input)
    # Level 1 rows take the canonical division title; make sure every division present has one.
    seen = {n for n, _ in rows}
    divisions_present = sorted({n[:2] for n, _ in rows})
    fixed = []
    for n, t in rows:
        if level(n) == 1 and n[:2] in DIVISIONS:
            t = DIVISIONS[n[:2]]
        fixed.append((n, t.replace('\t', ' ').strip()))
    for d in divisions_present:
        if f"{d} 00 00" not in seen and d in DIVISIONS:
            fixed.append((f"{d} 00 00", DIVISIONS[d]))
    fixed.sort(key=lambda r: r[0])
    bad = [r for r in fixed if len(r[1]) < 2]
    if bad:
        print('Entries with empty titles:', bad[:5], file=sys.stderr)
        sys.exit(1)
    counts = {1: 0, 2: 0, 3: 0, 4: 0}
    for n, _ in fixed:
        counts[level(n)] += 1
    body = '\n'.join(f"{n}\t{t}" for n, t in fixed)
    note = a.source_note.replace('`', "'")
    ts = f'''// GENERATED by scripts/masterformat/build_masterformat_edition.py on {datetime.date.today().isoformat()}.
// Do not edit by hand. MasterFormat numbers and titles are the property of CSI and CSC and are
// held here under the firm's license; see lib/masterformat/README.md.
import type {{ MasterFormatEditionSource }} from "../types";

export const edition: MasterFormatEditionSource = {{
  id: "{a.edition}",
  label: "MasterFormat {a.edition}",
  loaded: true,
  sourceNote: `{note}`,
  divisions: {{{', '.join(f'"{d}": "{DIVISIONS[d]}"' for d in divisions_present if d in DIVISIONS)}}},
  reservedDivisions: {sorted(RESERVED)!r},
  counts: {{ level1: {counts[1]}, level2: {counts[2]}, level3: {counts[3]}, level4: {counts[4]} }},
  tsv: `{body}`,
}};
'''
    open(a.out, 'w', encoding='utf-8').write(ts)
    print(f"wrote {a.out}: {len(fixed)} sections across {len(divisions_present)} divisions; levels {counts}")

if __name__ == '__main__':
    main()
