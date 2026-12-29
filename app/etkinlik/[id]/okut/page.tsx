import type { Metadata } from "next";
import { okutmaEngeli } from "../../../../kapi/kurallar.ts";
import { etkinlikYetkilisiGerekli } from "../../../../kulup/yetki.ts";
import { SayfaBasligi } from "../../../../tasarim/sayfa-basligi.tsx";
import { KapaliKutusu, KapaliyiTazele, Okutma, SayacYazisi } from "./okutma.tsx";
import { kapaliYazisi } from "./yazilar.ts";

export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]/okut">): Promise<Metadata> {
  await etkinlikYetkilisiGerekli((await params).id);
  return { title: "Bilet okut | Kampüs Etkinlik" };
}

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

/** Afiş rengi bilerek yoktur: burada renk yalnızca biletin sonucunu anlatır (SPEC.md, "Tasarım"). */
export default async function OkutSayfasi({ params }: PageProps<"/etkinlik/[id]/okut">) {
  const { etkinlik } = await etkinlikYetkilisiGerekli((await params).id);
  const { id, baslik, baslangic, girdi, kayitli } = etkinlik;
  const engel = okutmaEngeli(etkinlik);
  const sayac = { girdi, kayitli };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-5 py-5">
      <SayfaBasligi geri={{ yol: `/etkinlik/${id}`, ad: "Etkinlik" }}>Bilet okut</SayfaBasligi>
      <p className="line-clamp-2 font-medium wrap-anywhere text-muted-foreground">{baslik}</p>
      {engel ? (
        <>
          <KapaliyiTazele etkinlikId={id} />
          <SayacYazisi {...sayac} />
          <KapaliKutusu neden={kapaliYazisi(engel, baslangic)} />
        </>
      ) : (
        <Okutma etkinlikId={id} ilkSayac={sayac} />
      )}
    </main>
  );
}
