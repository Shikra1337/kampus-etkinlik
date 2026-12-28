import Link from "next/link";
import type { ReactNode } from "react";

type Geri = { yol: string; ad: string };
const ANA_SAYFA: Geri = { yol: "/", ad: "Ana sayfa" };

/** Yuvarlak geri oku. */
export function GeriDugmesi({ yol, ad }: Geri) {
  return (
    <Link
      href={yol}
      aria-label={ad}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-yazi bg-white text-yazi hover:bg-[#f0f0f0]"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5}>
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </Link>
  );
}

/** Sayfanın adı. `geri` verilirse solunda yuvarlak ok olur, adres verilmezse ana sayfaya döner. */
export function SayfaBasligi({ geri = false, children }: { geri?: boolean | Geri; children: ReactNode }) {
  const hedef = geri === true ? ANA_SAYFA : geri;
  return (
    <div className="flex items-center gap-4">
      {hedef && <GeriDugmesi {...hedef} />}
      <h1 className="min-w-0 wrap-anywhere font-baslik text-2xl leading-tight font-bold md:text-3xl">{children}</h1>
    </div>
  );
}
