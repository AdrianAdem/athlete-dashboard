import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "@/components/glass/page-header";
import { LEGAL } from "./legal-config";

export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pt-[env(safe-area-inset-top)] pb-16">
      <PageHeader className="-mx-4" back="/" kicker={`Stand: ${LEGAL.updated}`} title={title} />
      <div className="panel space-y-6 text-[15px] leading-relaxed text-white/80">{children}</div>
      <nav className="mt-6 flex flex-wrap gap-x-5 px-1 text-[13px] leading-[44px] font-semibold text-[var(--mute)]">
        <Link to="/datenschutz">Datenschutz</Link>
        <Link to="/impressum">Impressum</Link>
        <Link to="/gesundheitshinweis">Gesundheitshinweis</Link>
      </nav>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[17px] font-bold text-white">{title}</h2>
      {children}
    </section>
  );
}

export function LegalLinks({ className }: { className?: string }) {
  return (
    <p className={className}>
      <Link to="/datenschutz" className="underline">
        Datenschutz
      </Link>
      {" · "}
      <Link to="/impressum" className="underline">
        Impressum
      </Link>
      {" · "}
      <Link to="/gesundheitshinweis" className="underline">
        Gesundheitshinweis
      </Link>
    </p>
  );
}
