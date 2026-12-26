import { Link } from "wouter";

export default function Welcome() {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-sidebar px-6 py-8 text-sidebar-foreground md:px-16">
      <div className="flex items-center gap-3">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="h-10 w-10" />
        <span className="font-display text-xl text-sidebar-accent-foreground">Cascadia Precon</span>
      </div>
      <div className="flex max-w-2xl flex-1 flex-col justify-center py-12">
        <h1 className="font-display text-4xl leading-tight text-sidebar-accent-foreground md:text-5xl">
          Estimates you can trace, signed by people you can name.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-sidebar-foreground/75">
          Conceptual estimating for Pacific Northwest projects, with a separate arithmetic audit and human review
          gates. Access is limited to approved team members.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/sign-in" className="rounded-full bg-sidebar-primary px-6 py-3 text-sm font-semibold text-sidebar-primary-foreground" data-testid="link-sign-in">
            Sign in
          </Link>
          <Link href="/sign-up" className="rounded-full border border-sidebar-primary/50 px-6 py-3 text-sm font-semibold text-sidebar-accent-foreground" data-testid="link-sign-up">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}
