import type { Asama, Gorunurluk } from "../../etkinlik/kurallar.ts";
import { ayinGunu, kisaTarih, turkiyeSaati } from "../../etkinlik/zaman.ts";
import type { RenkAnahtari, SekilAnahtari } from "../../tasarim/afis-sekilleri.tsx";
import { IPTAL_ETIKETI, LINKLI_ETIKETI } from "../../tasarim/bicimler.ts";

type Etkinlik = {
  id: string;
  baslik: string;
  baslangic: Date;
  kontenjan: number;
  kayitli: number;
  sekil: SekilAnahtari;
  renk: RenkAnahtari;
  asama: Asama;
  gorunurluk: Gorunurluk;
};

const DURUM: Partial<Record<Asama, string>> = { basladi: "Başladı", bitti: "Sona erdi" };

/** Kulüp ve yönetici sayfasındaki afiş. Altında kayıtlı sayısı, etkinliğin durumu ve linkli olduğu yazar. */
export function etkinlikAfisi(etkinlik: Etkinlik, kulup?: string) {
  const { id, baslik, kontenjan, kayitli, sekil, renk, asama, gorunurluk } = etkinlik;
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
        {DURUM[asama] && <span>{DURUM[asama]}</span>}
        <span>{asama === "taslak" ? `${kontenjan} yer` : `${kayitli} / ${kontenjan} kişi kayıtlı`}</span>
        {asama === "iptal" && <span className={IPTAL_ETIKETI}>İptal edildi</span>}
        {gorunurluk === "linkle" && <span className={LINKLI_ETIKETI}>Yalnızca linkle</span>}
      </span>
    ),
  };
}
