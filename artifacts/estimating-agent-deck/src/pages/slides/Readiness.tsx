export default function Readiness() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>SHEET P-07</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3vh]">
        <div className="flex justify-between items-end">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Sheet P-07</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Production Readiness &amp; Shadow Mode</h1>
        </div>
          <div className="rounded-[0.8vw] bg-accent text-white px-[2vw] py-[1.4vh] text-[1.9vw] font-extrabold tracking-[0.04em]">GO-LIVE READY</div>
        </div>
        <div className="flex gap-[1.6vw]">
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">Accuracy Target</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">80%</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">Locked</div>
              </div>
            </div>
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">Critical Errors</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">0</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">CE-01–05</div>
              </div>
            </div>
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">Max Cost / Case</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">$1.50</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">Cap</div>
              </div>
            </div>
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">Shadow Pass</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">100.0%</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">2 runs</div>
              </div>
            </div>
        </div>
        <div className="grid grid-cols-[1fr_1fr] gap-[3vw]">
          <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Signed by Tai Dunson — </span>locked acceptance criteria</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Five zero-tolerance errors — </span>block unauthorized bids, unverified math, missed public-bid rules</div>
            </div>
          </div>
          <div className="flex flex-col gap-[1vh]">
            <div className="text-[1.5vw] font-semibold text-muted uppercase">Three-tier Entitlements Matrix</div>
            <div className="flex h-[6vh] rounded-[0.6vw] overflow-hidden text-[1.6vw] font-bold">
              <div className="flex-1 bg-[rgba(13,148,136,0.15)] flex items-center justify-center">Read</div>
              <div className="flex-1 bg-[rgba(13,148,136,0.45)] flex items-center justify-center">Draft-Write</div>
              <div className="flex-1 bg-primary text-white flex items-center justify-center">Human-Only</div>
            </div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 15</span>
        </div>
      </div>
    </div>
  );
}
