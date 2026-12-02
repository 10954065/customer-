import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="relative z-10 w-fit">
          <Logo className="[&_rect]:fill-primary-foreground/15" />
        </Link>
        <div className="relative z-10 max-w-md space-y-4">
          <p className="text-3xl font-semibold leading-tight tracking-tight">
            Keep every customer relationship moving forward.
          </p>
          <p className="text-primary-foreground/80">
            Organise your customers, follow up on time, remember the dates that matter and win back the
            people who haven&apos;t returned — all from one workspace.
          </p>
        </div>
        <p className="relative z-10 text-sm text-primary-foreground/70">
          CustomerLoop is built and operated by Sunleon Router Enterprise.
        </p>
        <svg aria-hidden="true" viewBox="0 0 600 600" className="absolute -right-40 -bottom-40 size-[620px] opacity-15">
          <circle cx="300" cy="300" r="220" fill="none" stroke="currentColor" strokeWidth="40" strokeDasharray="1100 300" />
          <circle cx="300" cy="300" r="120" fill="none" stroke="currentColor" strokeWidth="24" strokeDasharray="560 200" />
        </svg>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-10">
        <Link href="/" className="mb-10 lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">{children}</div>
      </main>
    </div>
  );
}
