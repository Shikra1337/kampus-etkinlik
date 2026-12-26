import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kampüs Etkinlik",
  description: "Kampüs etkinliklerine kaydol, QR biletini al.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
