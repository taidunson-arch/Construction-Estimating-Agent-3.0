export default function Hillclimbing() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>SHEET V-05</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[4vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Continuous Improvement</div>
          <h1 className="text-[3.2vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>SME Trace Review &amp; Automated Skill Hillclimbing</h1>
        </div>
        <div className="flex gap-[1.2vw] items-stretch">
          <div className="flex-1 card px-[1.6vw] py-[2.6vh]">
            <div className="text-[2.6vw] font-extrabold text-accent leading-none">01</div>
            <div className="text-[1.8vw] font-bold mt-[1.2vh]">Grade</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.8vh]">Inline Pass / Fail with failure-mode tags and rationale</div>
          </div>
          <div className="flex-1 card px-[1.6vw] py-[2.6vh]">
            <div className="text-[2.6vw] font-extrabold text-accent leading-none">02</div>
            <div className="text-[1.8vw] font-bold mt-[1.2vh]">Promote</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.8vh]">Real edge cases become permanent Golden Dataset tests</div>
          </div>
          <div className="flex-1 card px-[1.6vw] py-[2.6vh]">
            <div className="text-[2.6vw] font-extrabold text-accent leading-none">03</div>
            <div className="text-[1.8vw] font-bold mt-[1.2vh]">Cluster</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.8vh]">Missed scope, regulatory errors, pricing gaps on Sheet V-05</div>
          </div>
          <div className="flex-1 card px-[1.6vw] py-[2.6vh]">
            <div className="text-[2.6vw] font-extrabold text-accent leading-none">04</div>
            <div className="text-[1.8vw] font-bold mt-[1.2vh]">Patch</div>
            <div className="text-[1.6vw] text-[#475569] leading-[1.35] mt-[0.8vh]">Claude drafts a 'When X, do Y' rule as a new skill version</div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 13</span>
        </div>
      </div>
    </div>
  );
}
