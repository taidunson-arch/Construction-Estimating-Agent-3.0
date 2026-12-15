export default function Auditor() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1fr_1.2fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>A10 AUDIT</div>
          <div>2026</div>
        </div>
      </div>
      <div className="rounded-[1vw] bg-primary text-white px-[2.6vw] py-[4vh] flex flex-col justify-center">
        <div className="text-[1.5vw] font-semibold uppercase tracking-[0.05em] text-[#5EEAD4]">Recalculation Variance</div>
        <div className="text-[10vw] font-extrabold leading-none tracking-[-0.03em] mt-[1vh]">$0.00</div>
        <div className="text-[1.7vw] leading-[1.4] mt-[2vh] opacity-90">Hard release blocker on any variance &gt;= $0.01</div>
        <div className="mt-[3vh] h-[1px] bg-white opacity-20" />
        <div className="text-[1.6vw] leading-[1.4] mt-[2vh] opacity-80">Separate integer-cent code path recalculates every line item and markup from scratch</div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Zero-Tolerance Verification</div>
          <h1 className="text-[3.2vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>A10 Independent Auditor</h1>
        </div>
        <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Confidence grades — </span>A / B / C on every line</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Stale vendor quotes — </span>flagged before release</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Unconfirmed AI plugs — </span>and missing scope divisions</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Overrides — </span>named human approver + written justification, logged to the audit chain</div>
            </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 8</span>
        </div>
      </div>
    </div>
  );
}
