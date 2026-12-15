export default function Title() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[3fr_2fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>PRECON WORKBENCH</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center">
        <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Pacific Northwest · Class 4 &amp; 5</div>
        <h1 className="text-[4.8vw] font-extrabold leading-[1.05] tracking-[-0.02em] m-0 mb-[2.4vh]">Cascadia Precon Estimating Agent</h1>
        <p className="text-[1.75vw] text-[#475569] leading-[1.45] m-0 mb-[4vh] max-w-[50vw]">An auditable, Claude-powered preconstruction workbench for Pacific Northwest Class 4 &amp; 5 estimating — built with deterministic math, regulatory compliance, and Anthropic's FDE production playbook.</p>
        <div className="flex gap-[1.6vw]">
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">Golden Pass Rate</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">90.0%</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">Held-Out 100%</div>
              </div>
            </div>
            <div className="card flex-1 px-[1.8vw] py-[2.2vh]">
              <div className="text-[1.5vw] font-semibold text-muted uppercase mb-[0.8vh]">A10 Variance</div>
              <div className="flex items-baseline gap-[0.8vw]">
                <div className="text-[3.4vw] font-bold leading-none">$0.00</div>
                <div className="pill whitespace-nowrap text-[1.5vw] font-semibold px-[0.8vw] py-[0.4vh]">Audit</div>
              </div>
            </div>
        </div>
      </div>
      <div className="card px-[2.6vw] py-[4vh] flex flex-col justify-between">
        <div>
          <div className="text-[1.5vw] font-semibold text-muted uppercase">Active Pursuit Pipeline</div>
          <div className="text-[5.5vw] font-extrabold leading-none mt-[1vh]">$89.15M</div>
          <div className="text-[1.5vw] text-muted mt-[1vh]">across 3 live PNW projects</div>
        </div>
        <div className="flex items-end gap-[1.6vw] h-[26vh] border-b-2 border-[#E2E8F0] pb-[1vh]">
          <div className="flex-1 flex flex-col items-center gap-[1vh]"><div className="text-[1.5vw] font-bold">$20.15M</div><div className="w-full h-[12vh] rounded-t-[0.4vw] bg-[rgba(13,148,136,0.35)]" /><div className="text-[1.5vw] text-muted">Portland</div></div>
          <div className="flex-1 flex flex-col items-center gap-[1vh]"><div className="text-[1.5vw] font-bold">$41.41M</div><div className="w-full h-[19vh] rounded-t-[0.4vw] bg-accent" /><div className="text-[1.5vw] text-muted">Seattle</div></div>
          <div className="flex-1 flex flex-col items-center gap-[1vh]"><div className="text-[1.5vw] font-bold">$27.58M</div><div className="w-full h-[15vh] rounded-t-[0.4vw] bg-[rgba(13,148,136,0.6)]" /><div className="text-[1.5vw] text-muted">Sacramento</div></div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 1</span>
        </div>
      </div>
    </div>
  );
}
