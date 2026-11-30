import type { Metadata, Viewport } from "next";
import { Jost } from "next/font/google";

import { copy } from "@/lib/copy";

import "./globals.css";

// Jost は可変フォントなので、太さ（タイマーの数字は 200、UI は 400〜500）は CSS で指定する
const jost = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap" });

export const metadata: Metadata = {
  title: copy.appName,
  description: copy.description,
};

export const viewport: Viewport = {
  themeColor: "#0a0e1a",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jost.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
