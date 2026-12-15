export default function Traces() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1.1fr_1fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>OBSERVABILITY</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Anthropic FDE Playbook</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Observable Agent Traces</h1>
        </div>
        <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Live SSE streaming — </span>every tool call and result in the pursuit chat</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Agent Trace bar — </span>inputs, outputs, duration, turn latency</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Token accounting — </span>input, output, and USD cost per turn</div>
            </div>
        </div>
      </div>
      <div className="card px-[2.2vw] py-[3vh] flex flex-col justify-center gap-[1.6vh] font-mono">
        <div className="text-[1.5vw] font-semibold text-muted uppercase font-body">Agent Trace · per turn</div>
        <div className="flex justify-between text-[1.6vw] border-b border-[#E2E8F0] pb-[1vh]"><span>evaluate_regulatory_rules</span><span className="text-accent">ok</span></div>
        <div className="flex justify-between text-[1.6vw] border-b border-[#E2E8F0] pb-[1vh]"><span>solve_commercial_scenarios</span><span className="text-accent">ok</span></div>
        <div className="flex justify-between text-[1.6vw] border-b border-[#E2E8F0] pb-[1vh]"><span>run_independent_audit</span><span className="text-accent">ok</span></div>
        <div className="font-body mt-[1vh]">
          <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-muted">Cost vs. per-case cap</span><span className="font-bold">$1.50 cap</span></div>
          <div className="h-[1.8vh] rounded-full bg-[#EEF2F6]"><div className="h-full w-[100%] rounded-full bg-[rgba(13,148,136,0.3)]" /></div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 12</span>
        </div>
      </div>
    </div>
  );
}
