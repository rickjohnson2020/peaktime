import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { copy } from "@/lib/copy";

export const metadata: Metadata = { title: `${copy.pages.about.title} · ${copy.appName}` };

export default function AboutPage() {
  return <LegalPage page={copy.pages.about} />;
}
