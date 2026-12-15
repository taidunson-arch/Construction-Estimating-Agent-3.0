export default function Governance() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>GOVERNANCE</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3.4vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Human-in-the-Loop</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Governance &amp; Deliverables</h1>
        </div>
        <div className="card px-[3vw] py-[3vh] relative">
          <div className="absolute left-[10%] right-[10%] top-[5.5vh] h-[2px] bg-[#E2E8F0]" />
          <div className="relative flex">
          <div className="flex-1 flex flex-col items-center gap-[1vh]">
            <div className="w-[5vw] h-[5vw] rounded-full bg-accent text-white flex items-center justify-center text-[2vw] font-extrabold">G0</div>
            <div className="text-[1.7vw] font-bold text-center">Go / No-Go</div>
          </div>
          <div className="flex-1 flex flex-col items-center gap-[1vh]">
            <div className="w-[5vw] h-[5vw] rounded-full bg-accent text-white flex items-center justify-center text-[2vw] font-extrabold">G1</div>
            <div className="text-[1.7vw] font-bold text-center">Scope &amp; Regs</div>
          </div>
          <div className="flex-1 flex flex-col items-center gap-[1vh]">
            <div className="w-[5vw] h-[5vw] rounded-full bg-accent text-white flex items-center justify-center text-[2vw] font-extrabold">G2</div>
            <div className="text-[1.7vw] font-bold text-center">Pricing &amp; Risk</div>
          </div>
          <div className="flex-1 flex flex-col items-center gap-[1vh]">
            <div className="w-[5vw] h-[5vw] rounded-full bg-accent text-white flex items-center justify-center text-[2vw] font-extrabold">G3</div>
            <div className="text-[1.7vw] font-bold text-center">Release</div>
          </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-[3vw]">
          <div className="border-t-2 border-accent pt-[1.4vh]"><div className="text-[1.8vw] font-bold">Drafts only</div><div className="text-[1.6vw] text-[#475569] leading-[1.35]">Agent never approves gates, signs proposals, or releases a bid</div></div>
          <div className="border-t-2 border-accent pt-[1.4vh]"><div className="text-[1.8vw] font-bold">SHA-256 audit chain</div><div className="text-[1.6vw] text-[#475569] leading-[1.35]">Every action, skill edit, override, and response</div></div>
          <div className="border-t-2 border-accent pt-[1.4vh]"><div className="text-[1.8vw] font-bold">One-click export</div><div className="text-[1.6vw] text-[#475569] leading-[1.35]">Multi-sheet .xlsx with live formulas + Basis of Estimate Markdown</div></div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 11</span>
        </div>
      </div>
    </div>
  );
}
