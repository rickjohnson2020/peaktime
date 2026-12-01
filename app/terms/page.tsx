import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { copy } from "@/lib/copy";

export const metadata: Metadata = { title: `${copy.pages.terms.title} · ${copy.appName}` };

export default function TermsPage() {
  return <LegalPage page={copy.pages.terms} />;
}
