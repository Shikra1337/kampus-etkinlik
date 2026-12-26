import Link from "next/link";
import { Suspense } from "react";
import { HesapDurumu } from "./hesap-durumu.tsx";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">Kampüs Etkinlik</h1>
      <p>Çok yakında burada.</p>
      <Suspense fallback={<p>…</p>}>
        <HesapDurumu />
      </Suspense>
      <Link href="/gizlilik" className="text-sm text-gray-600 underline">
        Gizlilik
      </Link>
    </main>
  );
}
