export default function Memory() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>SHEET M-03</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Institutional Memory · Sheet M-03</div>
          <h1 className="text-[3.2vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Project Memory Wiki &amp; Contradiction Tracking</h1>
        </div>
        <div className="grid grid-cols-[1fr_1.4fr] gap-[3vw] flex-1">
          <div className="rounded-[1vw] bg-[rgba(13,148,136,0.1)] px-[2.4vw] py-[3vh] flex flex-col justify-center">
            <div className="text-[8vw] font-extrabold leading-none text-accent">6</div>
            <div className="text-[1.8vw] font-semibold mt-[1vh] leading-[1.35]">structured memory pages across subcontractors, jurisdictions, clients, and suppliers</div>
          </div>
          <div className="flex flex-col justify-center gap-[2.4vh]">
            <div className="card px-[2vw] py-[2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[1vh]">Alias resolution</div>
              <div className="flex items-center gap-[1vw] text-[1.7vw] font-semibold"><span className="pill px-[0.8vw] py-[0.4vh]">Cascade Drywall</span><span className="pill px-[0.8vw] py-[0.4vh]">CDA Drywall</span><span className="text-accent">→</span><span>one canonical history</span></div>
            </div>
            <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Historical exclusions — </span>recurring UL firestopping omissions become automatic plug reminders</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Provenance — </span>verified dates, source references, unresolved scope contradictions</div>
            </div>
            </div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 10</span>
        </div>
      </div>
    </div>
  );
}
