export default function Scope() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-primary grid grid-cols-1 grid-rows-[auto_1fr_auto] gap-x-[4vw] gap-y-[3vh] px-[4vw] py-[4vh]">
      <div className="col-span-full flex justify-between items-center border-b border-[#E2E8F0] pb-[1.8vh]">
        <div className="flex items-center gap-[1vw]">
          <div className="w-[2vw] h-[2vw] bg-accent rounded-[0.4vw]" />
          <div className="text-[1.5vw] font-bold tracking-[0.02em]">Cascadia Precon</div>
        </div>
        <div className="flex gap-[2vw] text-[1.5vw] font-medium text-muted">
          <div>PROFILE A</div>
          <div>2026</div>
        </div>
      </div>
      <div className="flex flex-col gap-[3vh]">
        <div className="">
          <div className="text-[1.5vw] font-semibold text-accent uppercase tracking-[0.05em] mb-[1vh]">Target Market</div>
          <h1 className="text-[3.4vw] font-extrabold leading-[1.1] tracking-[-0.02em] m-0" style={{ textWrap: "balance" }}>Profile A Scope &amp; Target Market</h1>
        </div>
        <div className="grid grid-cols-[1fr_1fr] gap-[2vw] flex-1">
          <div className="flex flex-col gap-[2.6vh] justify-center">
            <div><div className="text-[1.5vw] font-semibold text-muted uppercase">Geography</div><div className="text-[2.2vw] font-bold">Oregon · California · Washington</div><div className="text-[1.6vw] text-[#475569]">Public and private pursuits</div></div>
            <div><div className="text-[1.5vw] font-semibold text-muted uppercase">Project Types</div><div className="text-[1.8vw] font-semibold leading-[1.35]">Multifamily, mixed-use podium, adaptive reuse, occupied substantial rehab</div></div>
            <div><div className="text-[1.5vw] font-semibold text-muted uppercase">Building Scale</div><div className="text-[3.6vw] font-extrabold leading-none">25,000 – 300,000 <span className="text-[1.8vw] text-muted font-semibold">GSF</span></div></div>
          </div>
          <div className="card px-[2.4vw] py-[3vh] flex flex-col justify-center gap-[3vh]">
            <div className="text-[1.8vw] font-bold">AACE 56R-08 Accuracy Range</div>
            <div className="relative h-[16vh]">
              <div className="absolute left-[37.5%] top-0 bottom-0 w-[2px] bg-primary" />
              <div className="absolute top-[1vh] h-[4.5vh] rounded-[0.4vw] bg-accent flex items-center justify-center text-white text-[1.5vw] font-bold" style={{ left: "18.75%", width: "50%" }}>Class 4: -15% / +25%</div>
              <div className="absolute top-[8vh] h-[4.5vh] rounded-[0.4vw] bg-[rgba(13,148,136,0.35)] flex items-center justify-center text-[1.5vw] font-bold" style={{ left: "6.25%", width: "81.25%" }}>Class 5: -25% / +40%</div>
            </div>
            <div className="flex justify-between text-[1.5vw] text-muted"><span>-30%</span><span>0</span><span>+50%</span></div>
          </div>
        </div>
      </div>
      <div className="col-span-full flex justify-between items-center border-t border-[#E2E8F0] pt-[1.6vh] text-[1.5vw] text-[#94A3B8] font-medium">
        <div>Cascadia Precon Estimating Agent</div>
        <div className="flex gap-[1vw]">
          <span>Confidential &amp; Proprietary</span>
          <span>•</span>
          <span>Page 3</span>
        </div>
      </div>
    </div>
  );
}
