import type { Metadata } from "next";

import { LegalPage } from "@/components/LegalPage";
import { copy } from "@/lib/copy";

export const metadata: Metadata = { title: `${copy.pages.privacy.title} · ${copy.appName}` };

export default function PrivacyPage() {
  return <LegalPage page={copy.pages.privacy} />;
}
