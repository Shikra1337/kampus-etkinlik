import type { Asama, Gorunurluk } from "../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../etkinlik/zaman.ts";
import type { RenkAnahtari, SekilAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import { IPTAL_ETIKETI, LINKLI_ETIKETI } from "../../tasarim/bicimler.ts";

type Etkinlik = {
  id: string;
  baslik: string;
  baslangic: Date;
  kontenjan: number;
  sekil: SekilAnahtari;
  renk: RenkAnahtari;
  asama: Asama;
  gorunurluk: Gorunurluk;
};

/** Kulüp ve yönetici sayfasındaki afiş. Altında etkinliğin durumu ve linkli olduğu yazar. */
export function etkinlikAfisi(etkinlik: Etkinlik, kulup?: string) {
  const { id, baslik, kontenjan, sekil, renk, asama, gorunurluk } = etkinlik;
  const baslangic = turkiyeSaati(etkinlik.baslangic);
  return {
    anahtar: id,
    sekil,
    renk,
    gun: ayinGunu(baslangic),
    ust: kisaTarih(baslangic),
    baslik,
    alt: (
      <span className="flex flex-col items-start">
        {kulup && <span>{kulup}</span>}
        {asama === "iptal" ? (
          <span className={IPTAL_ETIKETI}>İptal edildi</span>
        ) : (
          ({ bitti: "Sona erdi", basladi: "Başladı" }[asama as string] ?? `${kontenjan} yer`)
        )}
        {gorunurluk === "linkle" && <span className={LINKLI_ETIKETI}>Yalnızca linkle</span>}
      </span>
    ),
  };
}
