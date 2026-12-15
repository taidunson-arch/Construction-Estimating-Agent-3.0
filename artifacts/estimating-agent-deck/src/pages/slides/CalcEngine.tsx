export default function CalcEngine() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1.1fr_1fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>CALC ENGINE</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">A9 Commercial Solver</div>
          <h1 className="text-[3.1vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Deterministic Calculation Engine &amp; Circular Solver</h1>
        </div>
        <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Primary Calc Engine — </span>CSI extensions, escalation, per-GSF / per-unit metrics</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">A9 Fixed-Point Solver — </span>resolves circular bond, GL insurance, gross receipts tax, and margin</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Four contingency buckets — </span>Design, Construction, Escalation, Owner</div>
            </div>
        </div>
      </div>
      <div className="flex flex-col gap-[2vh] justify-center">
        <div className="card px-[2vw] py-[2.4vh]">
          <div className="text-[1.6vw] font-bold mb-[1.4vh]">Fixed-point loop</div>
          <div className="grid grid-cols-2 gap-[1vw] text-[1.6vw] font-semibold text-center">
            <div className="rounded-[0.6vw] bg-[rgba(13,148,136,0.12)] py-[1.4vh]">Bond ↻</div>
            <div className="rounded-[0.6vw] bg-[rgba(13,148,136,0.12)] py-[1.4vh]">GL Insurance ↻</div>
            <div className="rounded-[0.6vw] bg-[rgba(13,148,136,0.12)] py-[1.4vh]">Gross Receipts Tax ↻</div>
            <div className="rounded-[0.6vw] bg-accent text-white py-[1.4vh]">Margin → converge</div>
          </div>
        </div>
        <div className="card px-[2vw] py-[2.4vh] flex flex-col gap-[1.6vh]">
          <div className="text-[1.6vw] font-bold">State tax automation</div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">OR CAT</span><span className="font-bold">0.57%</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-accent" style={{ width: "100%" }} /></div>
              </div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">WA B&amp;O</span><span className="font-bold">0.471%</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-[rgba(13,148,136,0.35)]" style={{ width: "82.6%" }} /></div>
              </div>
          <div className="text-[1.5vw] text-muted">+ tiered surety bond schedules</div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 7</span>
        </div>
      </div>
    </div>
  );
}
