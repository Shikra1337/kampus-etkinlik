import Link from "next/link";
import type { ReactNode } from "react";

const SAYFALAR = [
  ["/", "Etkinlikler"],
  ["/biletlerim", "Biletlerim"],
] as const;

/** Ana sayfa ile Biletlerim'in üstü. Menü telefonda ekranın altında durur, sayfa altında ona yer bırakır. */
export function UstBolum({ secili, children }: { secili: (typeof SAYFALAR)[number][0]; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 md:px-0">
      <p className="mr-auto font-medium">Kampüs Etkinlik</p>
      <nav
        aria-label="Menü"
        className="fixed inset-x-0 bottom-0 z-10 flex gap-2 bg-white px-4 py-3 md:static md:gap-1 md:p-0"
      >
        {SAYFALAR.map(([yol, ad]) => (
          <Link
            key={yol}
            href={yol}
            aria-current={yol === secili ? "page" : undefined}
            className="flex min-h-12 flex-1 items-center justify-center rounded-full px-5 font-medium hover:bg-[#f0f0f0] aria-[current=page]:bg-yazi aria-[current=page]:text-white"
          >
            {ad}
          </Link>
        ))}
      </nav>
      <div className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-2">{children}</div>
    </div>
  );
}
