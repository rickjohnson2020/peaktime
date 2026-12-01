import Link from "next/link";

import { copy } from "@/lib/copy";
import type { Inline, LegalPageCopy } from "@/lib/legalCopy";

// About・Privacy・Terms の共通レイアウト。本文は lib/legalCopy.ts（copy.pages）。
// 画面全体は body で overflow: hidden にしているので（タイマー画面用）、このページは自分の中でスクロールする。

const PAGES = [
  { href: "/about", label: copy.footer.about },
  { href: "/privacy", label: copy.footer.privacy },
  { href: "/terms", label: copy.footer.terms },
] as const;

function Paragraph({ parts }: { parts: Inline[] }) {
  return (
    <p className="legal-paragraph">
      {parts.map((part, i) =>
        typeof part === "string" ? (
          part
        ) : (
          // 外部のページは新しいタブで開く。mailto: は新しいタブにすると空のタブが残るブラウザがあるので、そのまま開く
          <a
            key={i}
            href={part.href}
            {...(part.href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
          >
            {part.text}
          </a>
        ),
      )}
    </p>
  );
}

export function LegalPage({ page }: { page: LegalPageCopy }) {
  return (
    <div className="legal-page">
      <main className="legal-main">
        <Link href="/" className="legal-back">
          <span aria-hidden="true">{"← "}</span>
          {copy.pages.back}
        </Link>
        <h1>{page.title}</h1>
        <Paragraph parts={page.intro} />
        {page.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            {section.paragraphs.map((parts, i) => (
              <Paragraph key={i} parts={parts} />
            ))}
          </section>
        ))}
        <p className="legal-updated">{copy.pages.lastUpdated}</p>
        <nav aria-label={copy.pages.otherPages} className="legal-nav">
          {PAGES.map((p) => (
            <Link key={p.href} href={p.href}>
              {p.label}
            </Link>
          ))}
        </nav>
      </main>
    </div>
  );
}
