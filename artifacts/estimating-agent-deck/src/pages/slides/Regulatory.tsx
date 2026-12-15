export default function Regulatory() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1fr_1.3fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>SHEET R-04</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">A14 · Sheet R-04</div>
          <h1 className="text-[3.2vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Regulatory &amp; Compliance Engine</h1>
        </div>
        <div className="flex items-baseline gap-[1.2vw]"><div className="text-[9vw] font-extrabold leading-none text-accent">19</div><div className="text-[1.8vw] font-semibold leading-[1.3]">deterministic compliance rules</div></div>
        <div className="text-[1.75vw] text-[#475569] leading-[1.45]">Statutory flags and required allowances surface automatically before Gate 1 sign-off.</div>
      </div>
      <div className="card px-[2.4vw] py-[3vh] flex flex-col justify-center gap-[2.6vh]">
            <div className="grid grid-cols-[9vw_1fr] gap-[1.4vw] items-center">
              <div className="text-[1.8vw] font-bold">Federal</div>
              <div>
                <div className="h-[2.4vh] rounded-[0.3vw] bg-accent" style={{ width: "100%" }} />
                <div className="text-[1.5vw] text-muted mt-[0.6vh] leading-[1.3]">Davis-Bacon (29 CFR 1.6 90-day rule), HUD HOME &amp; Section 8 PBV, BABA</div>
              </div>
            </div>
            <div className="grid grid-cols-[9vw_1fr] gap-[1.4vw] items-center">
              <div className="text-[1.8vw] font-bold">Oregon</div>
              <div>
                <div className="h-[2.4vh] rounded-[0.3vw] bg-accent" style={{ width: "55%" }} />
                <div className="text-[1.5vw] text-muted mt-[0.6vh] leading-[1.3]">OR BOLI &amp; Portland Title 24.85 seismic</div>
              </div>
            </div>
            <div className="grid grid-cols-[9vw_1fr] gap-[1.4vw] items-center">
              <div className="text-[1.8vw] font-bold">California</div>
              <div>
                <div className="h-[2.4vh] rounded-[0.3vw] bg-accent" style={{ width: "55%" }} />
                <div className="text-[1.5vw] text-muted mt-[0.6vh] leading-[1.3]">CA DIR &amp; Subletting Fair Practices</div>
              </div>
            </div>
            <div className="grid grid-cols-[9vw_1fr] gap-[1.4vw] items-center">
              <div className="text-[1.8vw] font-bold">Washington</div>
              <div>
                <div className="h-[2.4vh] rounded-[0.3vw] bg-accent" style={{ width: "75%" }} />
                <div className="text-[1.5vw] text-muted mt-[0.6vh] leading-[1.3]">WA L&amp;I, RCW 39.30.060 &amp; 15% apprenticeship</div>
              </div>
            </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 9</span>
        </div>
      </div>
    </div>
  );
}
