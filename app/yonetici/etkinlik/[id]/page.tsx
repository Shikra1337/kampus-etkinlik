import { notFound } from "next/navigation";
import { yayinlanmisiGetir } from "../../../../etkinlik/islemler.ts";
import { yoneticiGerekli } from "../../../../giris/oturum.ts";
import { OnayliDugme } from "../../../../tasarim/onayli-dugme.tsx";
import { EtkinlikGorunumu, HERKESE } from "../../../etkinlik/etkinlik-gorunumu.tsx";
import { yoneticiBasligi } from "../../baslik.ts";
import { etkinlikKaldir } from "../../eylemler.ts";

export const generateMetadata = () => yoneticiBasligi("Etkinliği incele");

// Sayfanın tamamı oturuma bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

/** Yönetici burada etkinliği yalnızca okur ve kaldırır. Düzenleme yalnızca kulübün yetkilisindedir. */
export default async function YoneticiEtkinlikSayfasi({ params }: PageProps<"/yonetici/etkinlik/[id]">) {
  const { id: yoneticiId } = await yoneticiGerekli();
  const etkinlik = await yayinlanmisiGetir((await params).id, yoneticiId);
  if (!etkinlik) notFound();
  const { id, baslik, asama, gorunurluk, kulup } = etkinlik;

  return (
    <EtkinlikGorunumu etkinlik={etkinlik} geri={{ yol: "/yonetici", ad: "Yönetici" }} not={HERKESE[asama]}>
      <p>
        {gorunurluk === "linkle"
          ? "Bu etkinlik yalnızca linkle açılır, ana sayfada görünmez."
          : "Bu etkinlik herkese açık."}
      </p>
      <OnayliDugme eylem={etkinlikKaldir.bind(null, id)} dugme="Kaldır" neyi={baslik} soru="Etkinlik yayından kaldırılsın mı?">
        {baslik} listeden çıkacak, adresi ve linki kimseye açılmayacak. {kulup.ad} yalnızca adını ve yönetici tarafından
        kaldırıldığını görecek. Bu geri alınamaz.
      </OnayliDugme>
    </EtkinlikGorunumu>
  );
}
