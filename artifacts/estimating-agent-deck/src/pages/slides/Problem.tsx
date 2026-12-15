export default function Problem() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1fr_1fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>THE PROBLEM</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">The Problem</div>
          <h1 className="text-[3.2vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Why Preconstruction Needs a Different Kind of AI Agent</h1>
        </div>
        <div className="flex flex-col gap-[1.6vh]">
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Scope ambiguity — </span>Class 4 &amp; 5 conceptual estimates across adaptive reuse, rehab, and podium builds</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Chatbot failure — </span>hallucinated arithmetic, missed prevailing-wage triggers, no audit trail</div>
            </div>
            <div className="flex gap-[1.2vw] items-start border-b border-[#E2E8F0] pb-[1.4vh]">
              <div className="mt-[0.9vh] w-[0.8vw] h-[0.8vw] shrink-0 rounded-full bg-accent" />
              <div className="text-[1.65vw] leading-[1.35] text-[#475569]"><span className="font-bold text-primary">Humans own the gates — </span>the agent prepares verifiable drafts; people own every gate and bid release</div>
            </div>
        </div>
      </div>
      <div className="card px-[2.4vw] py-[3.5vh] flex flex-col justify-center gap-[2.4vh]">
        <div className="text-[1.8vw] font-bold border-b border-[#E2E8F0] pb-[1.6vh]">Where a bid swings by millions</div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">Missed regulatory rule</span><span className="font-bold">High risk</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-accent" style={{ width: "88%" }} /></div>
              </div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">Circular bond calculation</span><span className="font-bold">High risk</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-accent" style={{ width: "76%" }} /></div>
              </div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">Hallucinated arithmetic</span><span className="font-bold">High risk</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-accent" style={{ width: "82%" }} /></div>
              </div>
              <div>
                <div className="flex justify-between text-[1.5vw] mb-[0.6vh]"><span className="text-[#475569] font-medium">Missing audit trail</span><span className="font-bold">Medium</span></div>
                <div className="h-[1.6vh] rounded-full bg-[#EEF2F6]"><div className="h-full rounded-full bg-[rgba(13,148,136,0.35)]" style={{ width: "58%" }} /></div>
              </div>
        <div className="text-[1.5vw] text-muted leading-[1.4]">A single missed regulatory rule or circular bond calculation can swing a bid by millions.</div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 2</span>
        </div>
      </div>
    </div>
  );
}
