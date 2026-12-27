import Link from "next/link";
import type { ReactNode } from "react";

/** Sayfanın adı. `geri` verilirse solunda ana sayfaya dönen yuvarlak ok olur. */
export function SayfaBasligi({ geri = false, children }: { geri?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      {geri && (
        <Link
          href="/"
          aria-label="Ana sayfa"
          className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-yazi hover:bg-[#f0f0f0]"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5}>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      )}
      <h1 className="font-baslik text-2xl leading-tight font-bold md:text-3xl">{children}</h1>
    </div>
  );
}
