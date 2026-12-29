import type { Metadata } from "next";
import Link from "next/link";
import { duzenlenebilir, iptalEdilebilir, linkYenilenebilir, type Asama } from "../../../etkinlik/kurallar.ts";
import { gorunenEtkinlik } from "../../../kulup/yetki.ts";
import { OnayliDugme } from "../../../tasarim/onayli-dugme.tsx";
import { Button } from "../../../tasarim/ui/button.tsx";
import { EtkinlikGorunumu, etkinlikBasligi, HERKESE } from "../etkinlik-gorunumu.tsx";
import { etkinlikIptal, linkYenile, taslakYayinla } from "../eylemler.ts";
import { Kayit } from "../kayit.tsx";
import { LinkKutusu } from "../link-kutusu.tsx";

const YETKILIYE: Record<Asama, string> = {
  taslak: "Bu sayfayı yalnızca kulübün yetkilileri görür. Yayınlayınca herkes görür.",
  yayinda: "Etkinlik yayında, bu sayfayı herkes görür.",
  basladi: "Etkinlik başladı, bilgileri artık değiştirilemez. Bitene kadar iptal edilebilir.",
  bitti: "Bu etkinlik sona erdi. Değiştirilemez ve iptal edilemez.",
  iptal: "Bu etkinlik iptal edildi. Listede görünmez, bu adresten açılır.",
};
const LINKLIDE_YETKILIYE: Record<Asama, string> = {
  ...YETKILIYE,
  taslak: "Bu sayfayı yalnızca kulübün yetkilileri görür. Yayınlayınca etkinliği linkini bilenler görür.",
  yayinda: "Etkinlik yayında, yalnızca linkini bilenler görür.",
  iptal: "Bu etkinlik iptal edildi. Linkini açanlar iptal edildiğini görür.",
};

/** Göremeyen kişiye sekme başlığı ve link önizlemesi de "Bulunamadı" olur. */
export async function generateMetadata({ params }: PageProps<"/etkinlik/[id]">): Promise<Metadata> {
  return etkinlikBasligi(await gorunenEtkinlik((await params).id));
}

// Sayfanın tamamı veritabanına bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

export default async function EtkinlikSayfasi({ params }: PageProps<"/etkinlik/[id]">) {
  const etkinlik = await gorunenEtkinlik((await params).id);
  const { id, baslik, asama, kulup, surum, yetkili, linkKodu } = etkinlik;
  // Linkli etkinliğe yetkilisi de linkin koduyla kaydolur, kimliği kimseye yetmez.
  const kayit = <Kayit etkinlik={etkinlik} adres={linkKodu ? { kod: linkKodu } : { id }} />;
  if (!yetkili) return <EtkinlikGorunumu etkinlik={etkinlik} geri not={HERKESE[asama]} kayit={kayit} />;
  const linkli = etkinlik.gorunurluk === "linkle";

  return (
    <EtkinlikGorunumu
      etkinlik={etkinlik}
      geri={{ yol: `/kulup/${kulup.id}`, ad: kulup.ad }}
      not={(linkli ? LINKLIDE_YETKILIYE : YETKILIYE)[asama]}
      kayit={kayit}
    >
      {linkKodu && (
        // Link değişince "Kopyalandı" yazısı kalmasın.
        <LinkKutusu
          key={linkKodu}
          yol={`/link/${linkKodu}`}
          bilgi={
            asama === "taslak"
              ? "Etkinlik yayınlanana kadar link başkasına açılmaz."
              : "Bu linki paylaş. Tarayıcının adres çubuğundaki adres yalnızca yetkililere açılır."
          }
        />
      )}
      {asama !== "taslak" && (
        <div className="flex flex-wrap gap-3">
          {iptalEdilebilir(asama) && (
            <Button asChild>
              <Link href={`/etkinlik/${id}/okut`}>Bilet okut</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href={`/etkinlik/${id}/katilimcilar`}>Katılımcılar</Link>
          </Button>
        </div>
      )}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {asama === "taslak" && (
          <OnayliDugme ana eylem={taslakYayinla.bind(null, id, surum)} dugme="Yayınla" neyi={baslik} soru="Etkinlik yayınlansın mı?">
            {baslik} {linkli ? "linkini bilen herkese açılacak, ana sayfada görünmeyecek." : "ana sayfada görünecek ve herkese açılacak."}{" "}
            Yayınlanan etkinlik silinemez ve taslağa dönmez, yalnızca iptal edilebilir.
          </OnayliDugme>
        )}
        {duzenlenebilir(asama) && (
          <Button asChild variant="outline">
            <Link href={`/etkinlik/${id}/duzenle`}>Düzenle</Link>
          </Button>
        )}
        {linkli && linkYenilenebilir(asama) && (
          <OnayliDugme eylem={linkYenile.bind(null, id, surum)} dugme="Linki yenile" neyi={baslik} soru="Link yenilensin mi?">
            Eski link hemen çalışmaz olacak ve geri getirilemez. Yeni linki, görmesini istediğin kişilere yeniden göndermen
            gerekecek.
          </OnayliDugme>
        )}
        {iptalEdilebilir(asama) && (
          <OnayliDugme eylem={etkinlikIptal.bind(null, id, surum)} dugme="İptal et" neyi={baslik} soru="Etkinlik iptal edilsin mi?">
            {baslik} iptal edilecek{linkli ? ", linkini açanlar iptal edildiğini görecek" : " ve listeden çıkacak"}. Bu geri
            alınamaz, etkinlik yeniden yayınlanamaz.
          </OnayliDugme>
        )}
      </div>
    </EtkinlikGorunumu>
  );
}
