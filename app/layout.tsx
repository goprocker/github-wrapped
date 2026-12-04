import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Bricolage_Grotesque, Fraunces, Geist_Mono } from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
});

const editorial = Fraunces({
  subsets: ["latin"],
  variable: "--font-editorial",
});

const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: {
    default: "GitHub Wrapped",
    template: "%s · GitHub Wrapped",
  },
  description:
    "A story-style recap of a year on GitHub. Type a username. No account, no install.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${editorial.variable} ${mono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-[#07080a] text-[#f4efe6]">{children}</body>
    </html>
  );
}
