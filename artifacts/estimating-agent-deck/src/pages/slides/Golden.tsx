export default function Golden() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-[1fr_1.1fr] grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>EVALUATION</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col justify-center gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Golden Dataset v1.0</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Hillclimb vs. Held-Out Split</h1>
        </div>
        <div className="text-[1.75vw] text-[#475569] leading-[1.45]">10 completed OR/CA/WA historical projects, version-locked.</div>
        <div className="flex items-baseline gap-[1vw]"><div className="text-[9vw] font-extrabold leading-none">90.0%</div><div className="pill text-[1.6vw] font-semibold px-[0.9vw] py-[0.5vh]">9 of 10 · target 80.0%</div></div>
        <div className="text-[1.6vw] text-muted">Within AACE Class 4/5 tolerance</div>
      </div>
      <div className="card px-[2.6vw] py-[3.5vh] flex flex-col">
        <div className="text-[1.8vw] font-bold">Pass rate by split</div>
        <div className="relative flex items-end justify-around gap-[3vw] flex-1 border-b-2 border-[#E2E8F0] mt-[3vh] pb-[1vh]">
          <div className="absolute left-0 right-0 border-t-2 border-dashed border-primary" style={{ bottom: "calc(80% * 0.85 + 1vh)" }}><span className="absolute right-0 -top-[3.6vh] text-[1.5vw] font-semibold">80% target</span></div>
          <div className="flex-1 flex flex-col items-center justify-end h-full"><div className="text-[2.4vw] font-bold mb-[1vh]">87.5%</div><div className="w-full rounded-t-[0.5vw] bg-[rgba(13,148,136,0.45)]" style={{ height: "calc(87.5% * 0.85)" }} /></div>
          <div className="flex-1 flex flex-col items-center justify-end h-full"><div className="text-[2.4vw] font-bold mb-[1vh]">100.0%</div><div className="w-full rounded-t-[0.5vw] bg-accent" style={{ height: "85%" }} /></div>
        </div>
        <div className="flex justify-around gap-[3vw] mt-[1.4vh] text-center">
          <div className="flex-1"><div className="text-[1.7vw] font-bold">Hillclimb · 8</div><div className="text-[1.5vw] text-muted">Tunes Fat Skills</div></div>
          <div className="flex-1"><div className="text-[1.7vw] font-bold">Held-Out · 2</div><div className="text-[1.5vw] text-muted">Never seen in tuning</div></div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 14</span>
        </div>
      </div>
    </div>
  );
}
