export default function Roadmap() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>NEXT STEPS</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[5vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Rollout Roadmap</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Ready for pilot deployment across Cascadia Precon's active preconstruction team</h1>
        </div>
        <div className="flex gap-[2.4vw]">
          <div className="flex-1 flex flex-col gap-[1.4vh]">
            <div className="h-[1.2vh] rounded-full bg-accent" />
            <div className="text-[1.5vw] font-semibold text-accent uppercase">Complete</div>
            <div className="text-[2.2vw] font-bold">Prototype &amp; Shadow Mode</div>
            <div className="text-[1.65vw] text-[#475569] leading-[1.4]">Criteria locked · 90.0% Golden pass rate · 100.0% Shadow pass rate</div>
          </div>
          <div className="flex-1 flex flex-col gap-[1.4vh]">
            <div className="h-[1.2vh] rounded-full bg-[rgba(13,148,136,0.45)]" />
            <div className="text-[1.5vw] font-semibold text-accent uppercase">Next</div>
            <div className="text-[2.2vw] font-bold">Phased Pilot</div>
            <div className="text-[1.65vw] text-[#475569] leading-[1.4]">Expand live pursuit coverage across more OR/CA/WA estimators while monitoring Held-Out regressions</div>
          </div>
          <div className="flex-1 flex flex-col gap-[1.4vh]">
            <div className="h-[1.2vh] rounded-full bg-[#E2E8F0]" />
            <div className="text-[1.5vw] font-semibold text-accent uppercase">Then</div>
            <div className="text-[2.2vw] font-bold">Live Sustain</div>
            <div className="text-[1.65vw] text-[#475569] leading-[1.4]">Continuous SME grading, monthly skill hillclimbing, automated rollback if Held-Out drops below 80%</div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 16</span>
        </div>
      </div>
    </div>
  );
}
