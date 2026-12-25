// Original, dimensioned practice plan; PDF points at six points per foot.
export function practice() {
  const ops: string[] = [];
  const line = (x: number, y: number, a: number, b: number) =>
    ops.push(`${x} ${y} m ${a} ${b} l S`);
  const text = (x: number, y: number, n: number, s: string) =>
    ops.push(`BT /F1 ${n} Tf ${x} ${y} Td (${s}) Tj ET`);
  ops.push("0.12 0.25 0.21 RG 0.12 0.25 0.21 rg 0.5 w 12 12 696 456 re S");
  text(36, 436, 15, "LEVEL 01   /   FLOOR PLAN");
  text(550, 437, 9, "TRAINING ONLY");
  ops.push("4 w 60 100 600 270 re S");
  for (const x of [260, 460]) {
    line(x, 370, x, 258);
    line(x, 226, x, 100);
  }
  line(60, 200, 145, 200);
  line(178, 200, 260, 200);
  line(460, 200, 520, 200);
  line(553, 200, 660, 200);
  ops.push("0.6 w");
  for (const [x, y, label] of [
    [129, 280, "OFFICE 01"],
    [125, 145, "STORAGE"],
    [320, 236, "COMMONS"],
    [527, 280, "OFFICE 02"],
    [528, 145, "UTILITY"],
  ] as const) {
    text(x, y, 10, label);
    ops.push(`${x + 18} ${y + 25} 10 10 re S`);
    line(x + 18, y + 25, x + 28, y + 35);
    line(x + 18, y + 35, x + 28, y + 25);
  }
  line(60, 400, 660, 400);
  for (const x of [60, 660]) {
    line(x, 378, x, 409);
    line(x - 5, 395, x + 5, 405);
  }
  text(340, 406, 10, "100'-0\"");
  line(12, 65, 708, 65);
  text(36, 34, 10, "CASCADIA PRECON    /    PRACTICE PLAN");
  text(606, 31, 20, "A101");
  const stream = ops.join("\n");
  const parts = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 720 480] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let data = "%PDF-1.4\n";
  const entries = parts.map((part, i) => {
    const offset = data.length;
    data += `${i + 1} 0 obj\n${part}\nendobj\n`;
    return `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  const pos = data.length;
  data += `xref\n0 6\n0000000000 65535 f \n${entries.join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF`;
  return new File([data], "Practice plan.pdf", { type: "application/pdf" });
}
