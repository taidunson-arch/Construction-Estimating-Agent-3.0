import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center">
      <div className="tick-corners relative w-full max-w-lg border border-card-border bg-card p-8 reveal">
        <div className="label-caps">Sheet not in set</div>
        <div className="mt-2 font-display text-[96px] font-black leading-none text-primary/15">404</div>
        <h1 className="-mt-6 font-display text-2xl font-bold text-primary">This drawing was never issued.</h1>
        <p className="mt-2 text-sm text-muted-foreground">Check the drawing index on the left, or return to the command center.</p>
        <div className="mt-6 grid grid-cols-3 border-t border-card-border pt-3 font-mono text-[10px] text-muted-foreground">
          <span>REV —</span><span>SCALE N.T.S.</span><span className="text-right">STATUS VOID</span>
        </div>
        <Link href="/" className="mt-5 inline-block bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="link-404-home">Back to command center</Link>
      </div>
    </div>
  );
}
