export default function Tools() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>TOOLS</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3.4vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Claude Tool Layer</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Six Task-Shaped Deterministic Claude Tools</h1>
        </div>
        <div className="grid grid-cols-3 gap-x-[3vw] gap-y-[4vh]">
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">01</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">lookup_project_memory</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">Verified subcontractor, client, and jurisdiction wiki pages</div>
          </div>
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">02</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">evaluate_regulatory_rules</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">19 federal and OR/CA/WA statutory compliance checks</div>
          </div>
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">03</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">solve_commercial_scenarios</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">Circular bond, insurance, tax, and margin math for Low / Base / High bids</div>
          </div>
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">04</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">propose_estimate_line_item</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">Validates and inserts draft CSI line items tagged AI-unconfirmed</div>
          </div>
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">05</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">run_parametric_generator</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">A3 Class 4/5 CSI division quantities from building parameters</div>
          </div>
          <div className="border-t-2 border-accent pt-[1.4vh]">
            <div className="text-[1.5vw] font-bold text-muted">06</div>
            <div className="text-[1.75vw] font-bold font-mono text-primary">run_independent_audit</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.6vh]">Triggers A10 separate-path integer-cent verification</div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 6</span>
        </div>
      </div>
    </div>
  );
}
