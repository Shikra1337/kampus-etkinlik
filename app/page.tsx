import { Suspense } from "react";
import { VeritabaniDurumu } from "./veritabani-durumu.tsx";

export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="text-3xl font-bold">Kampüs Etkinlik</h1>
      <p>Çok yakında burada.</p>
      <Suspense fallback={<p>Veritabanı kontrol ediliyor…</p>}>
        <VeritabaniDurumu />
      </Suspense>
    </main>
  );
}
