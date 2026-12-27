import Link from "next/link";
import { Suspense } from "react";
import { AfisCizimi, RENKLER, type RenkAnahtari, type SekilAnahtari } from "../tasarim/afis-sekilleri.tsx";
import { LINK } from "../tasarim/bicimler.ts";
import { HesapDurumu } from "./hesap-durumu.tsx";

// Yalnızca süs. Etkinlik listesi 2.3'te gelince yerini gerçek afişlere bırakır.
const SUSLER: [SekilAnahtari, RenkAnahtari][] = [
  ["konser", "mavi"],
  ["satranc", "turuncu"],
  ["robotik", "sari"],
  ["uzay", "mor"],
  ["kahve", "pembe"],
  ["fotograf", "yesil"],
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col md:justify-center md:gap-10 md:p-8">
      <div className="flex flex-col items-start gap-4 px-5 py-8 md:p-0">
        <h1 className="font-baslik text-4xl leading-tight font-bold md:text-6xl">Kampüs Etkinlik</h1>
        <p className="text-lg">Çok yakında burada.</p>
        <div className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-2">
          <Suspense fallback={<p className="flex min-h-12 items-center">…</p>}>
            <HesapDurumu />
          </Suspense>
          <Link href="/gizlilik" className={LINK}>
            Gizlilik
          </Link>
        </div>
      </div>
      <div aria-hidden="true" className="grid flex-1 grid-cols-2 md:flex-none md:grid-cols-3 md:gap-4">
        {SUSLER.map(([sekil, renk]) => (
          <div
            key={sekil}
            className="flex min-h-36 items-end justify-end overflow-hidden md:min-h-52 md:rounded-2xl"
            style={{ backgroundColor: RENKLER[renk].zemin }}
          >
            <AfisCizimi sekil={sekil} renk={renk} className="w-[86%] max-w-60" />
          </div>
        ))}
      </div>
    </main>
  );
}
