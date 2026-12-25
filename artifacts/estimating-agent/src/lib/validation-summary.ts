export function auditDescription(entry: {
  entityType: string;
  detail: string;
}) {
  if (entry.entityType === "cost_calibration") {
    try {
      const { decision } = JSON.parse(entry.detail);
      return `Calibration ${decision.action} · ${decision.cause ?? "recommendation"} · ${decision.reason}`;
    } catch {
      return "Calibration review unavailable";
    }
  }
  if (entry.entityType !== "golden_replay") return entry.detail;
  try {
    const { results, controls } = JSON.parse(entry.detail);
    return `Regenerated ${results.length} benchmark estimates. ${controls.filter((c: { passed: boolean }) => c.passed).length} of ${controls.length} active pursuit checks passed. See Audit & Back-Test for coverage.`;
  } catch {
    return "Validation record unavailable.";
  }
}
