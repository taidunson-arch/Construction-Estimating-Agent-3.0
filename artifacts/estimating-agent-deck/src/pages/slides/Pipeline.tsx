export default function Pipeline() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>SHEET A-01</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[2.4vh]">
        <div className="flex justify-between items-end">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Command Center · Sheet A-01</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Live Pipeline Snapshot</h1>
        </div>
          <div className="flex gap-[1.2vw]">
            <div className="card px-[1.6vw] py-[1.4vh]"><div className="text-[1.5vw] text-muted font-semibold">PIPELINE</div><div className="text-[2.8vw] font-extrabold leading-none">$89.15M</div></div>
            <div className="card px-[1.6vw] py-[1.4vh]"><div className="text-[1.5vw] text-muted font-semibold">REVIEW GATES</div><div className="text-[2.8vw] font-extrabold leading-none">9</div></div>
            <div className="card px-[1.6vw] py-[1.4vh]"><div className="text-[1.5vw] text-muted font-semibold">BLOCKERS</div><div className="text-[2.8vw] font-extrabold leading-none text-accent">0</div></div>
          </div>
        </div>
        <div className="card px-[2.4vw] py-[1vh]">
          <div className="grid grid-cols-[10vw_1fr_22vw_8vw] items-center gap-[1.6vw] border-b border-[#E2E8F0] py-[2vh]">
            <div className="text-[1.5vw] font-bold text-accent">PRS-2026-014</div>
            <div><div className="text-[1.8vw] font-bold leading-tight">Pearl District 1928 Warehouse Adaptive Reuse</div><div className="text-[1.5vw] text-muted">Portland, OR · 58,000 GSF</div></div>
            <div className="flex items-center gap-[0.8vw]"><div className="h-[2.2vh] rounded-[0.3vw] bg-accent" style={{ width: "48%" }} /><span className="text-[1.8vw] font-bold">$20.15M</span></div>
            <div className="pill text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh] text-center">GMP</div>
          </div>
          <div className="grid grid-cols-[10vw_1fr_22vw_8vw] items-center gap-[1.6vw] border-b border-[#E2E8F0] py-[2vh]">
            <div className="text-[1.5vw] font-bold text-accent">PRS-2026-015</div>
            <div><div className="text-[1.8vw] font-bold leading-tight">Capitol Hill 5-Over-1 Mixed-Use Podium</div><div className="text-[1.5vw] text-muted">Seattle, WA · 112,000 GSF</div></div>
            <div className="flex items-center gap-[0.8vw]"><div className="h-[2.2vh] rounded-[0.3vw] bg-accent" style={{ width: "100%" }} /><span className="text-[1.8vw] font-bold">$41.41M</span></div>
            <div className="pill text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh] text-center">Negotiated</div>
          </div>
          <div className="grid grid-cols-[10vw_1fr_22vw_8vw] items-center gap-[1.6vw] border-b border-[#E2E8F0] py-[2vh]">
            <div className="text-[1.5vw] font-bold text-accent">PRS-2026-016</div>
            <div><div className="text-[1.8vw] font-bold leading-tight">Oak Park Affordable Housing Substantial Rehab</div><div className="text-[1.5vw] text-muted">Sacramento, CA · 64,000 GSF</div></div>
            <div className="flex items-center gap-[0.8vw]"><div className="h-[2.2vh] rounded-[0.3vw] bg-accent" style={{ width: "66%" }} /><span className="text-[1.8vw] font-bold">$27.58M</span></div>
            <div className="pill text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh] text-center">Hard Bid</div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 4</span>
        </div>
      </div>
    </div>
  );
}
