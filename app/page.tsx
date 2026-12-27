import Link from "next/link";
import { Suspense } from "react";
import { LINK } from "../tasarim/bicimler.ts";
import { EtkinlikListesi } from "./etkinlik-listesi.tsx";
import { HesapDurumu } from "./hesap-durumu.tsx";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 pt-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 md:px-0">
        <p className="font-medium">Kampüs Etkinlik</p>
        <div className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-2">
          <Suspense fallback={<p className="flex min-h-12 items-center">…</p>}>
            <HesapDurumu />
          </Suspense>
        </div>
      </div>
      <h1 className="px-5 font-baslik text-3xl leading-tight font-bold md:px-0 md:text-4xl">Bu hafta ne var?</h1>
      <Suspense fallback={<p className="px-5 md:px-0">…</p>}>
        <EtkinlikListesi />
      </Suspense>
      <footer className="mt-auto px-5 pb-6 md:px-0">
        <Link href="/gizlilik" className={LINK}>
          Gizlilik
        </Link>
      </footer>
    </main>
  );
}
