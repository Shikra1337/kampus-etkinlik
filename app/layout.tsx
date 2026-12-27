import type { Metadata } from "next";
import { Onest, Unbounded } from "next/font/google";
import "./globals.css";

// latin-ext; ş, ğ ve ı harflerini içerir.
const unbounded = Unbounded({ weight: "700", subsets: ["latin", "latin-ext"], variable: "--font-unbounded" });
const onest = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: "Kampüs Etkinlik",
  description: "Kampüs etkinliklerine kaydol, QR biletini al.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${unbounded.variable} ${onest.variable}`}>
      <body>{children}</body>
    </html>
  );
}
