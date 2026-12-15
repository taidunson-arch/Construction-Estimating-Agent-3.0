export default function Architecture() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>ARCHITECTURE</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">System Architecture</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Thin Harness, Fat Skills</h1>
        </div>
        <div className="grid grid-cols-[1fr_auto_1.3fr_auto_1fr] items-center gap-[1.2vw] flex-1">
          <div className="card px-[1.8vw] py-[3vh] h-full flex flex-col justify-center">
            <div className="text-[1.5vw] font-semibold text-accent uppercase">Thin Harness</div>
            <div className="text-[2.2vw] font-bold mt-[0.6vh]">A0 Lead Estimator</div>
            <div className="text-[1.6vw] text-[#475569] mt-[1vh] leading-[1.4]">Orchestrates Claude Sonnet 5.5, pursuit context, and deterministic tools</div>
          </div>
          <div className="text-[2.4vw] text-accent font-bold">→</div>
          <div className="rounded-[1vw] bg-accent text-white px-[2vw] py-[3vh] h-full flex flex-col justify-center">
            <div className="text-[1.5vw] font-semibold uppercase opacity-80">Versioned Fat Skills</div>
            <div className="text-[6vw] font-extrabold leading-none">12</div>
            <div className="text-[1.6vw] leading-[1.4] mt-[1vh]">Plain-markdown domain playbooks (A0–A15, SYS Resolver &amp; Improve) editable without redeploys</div>
          </div>
          <div className="text-[2.4vw] text-accent font-bold">→</div>
          <div className="card px-[1.8vw] py-[3vh] h-full flex flex-col justify-center">
            <div className="text-[1.5vw] font-semibold text-accent uppercase">Deterministic Engines</div>
            <div className="text-[2.2vw] font-bold mt-[0.6vh]">Zero LLM Arithmetic</div>
            <div className="text-[1.6vw] text-[#475569] mt-[1vh] leading-[1.4]">Quantities, extensions, markups, totals in TypeScript</div>
          </div>
        </div>
        <div className="border border-dashed border-accent rounded-[1vw] px-[2vw] py-[1.6vh] text-[1.7vw]"><span className="font-bold">Strict Workspace Isolation — </span><span className="text-[#475569]">client pricing and scope never cross pursuit boundaries</span></div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 5</span>
        </div>
      </div>
    </div>
  );
}
