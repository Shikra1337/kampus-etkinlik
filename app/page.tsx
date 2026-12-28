import Link from "next/link";
import { Suspense } from "react";
import { LINK } from "../tasarim/bicimler.ts";
import { EtkinlikListesi } from "./etkinlik-listesi.tsx";
import { HesapDurumu } from "./hesap-durumu.tsx";
import { UstBolum } from "./ust-bolum.tsx";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 pt-6 pb-18 md:px-8 md:pb-0">
      <UstBolum secili="/">
        <Suspense fallback={<p className="flex min-h-12 items-center">…</p>}>
          <HesapDurumu />
        </Suspense>
      </UstBolum>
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
