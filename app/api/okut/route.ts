import { kisaTarih, turkiyeSaati } from "../../../etkinlik/zaman.ts";
import { oturumdakiKisi } from "../../../giris/oturum.ts";
import { okut } from "../../../kapi/islemler.ts";
import type { OkutmaCevabi } from "../../../kapi/kurallar.ts";
import { kapaliYazisi } from "../../etkinlik/[id]/okut/yazilar.ts";

const cevapla = (cevap: OkutmaCevabi, status = 200) => Response.json(cevap, { status });

/**
 * Bilet okutma. Sunucu işlemi (Server Action) değildir: Next onları sıraya koyar, biri cevapsız kalırsa sonraki bilet
 * de beklerdi. Kod adreste değil gövdededir, adresler loglara yazılır.
 */
export async function POST(istek: Request) {
  // Başka site formla JSON gönderemez, tarayıcı önce izin sorar ve bu adres izin vermez.
  if (!istek.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  const govde: unknown = await istek.json().catch(() => null);
  const { etkinlikId, kod } = (govde ?? {}) as Record<string, unknown>;
  if (typeof etkinlikId !== "string" || typeof kod !== "string") return new Response(null, { status: 400 });

  const kisi = await oturumdakiKisi();
  if (!kisi?.ad) return cevapla({ sonuc: "giris" }, 401);
  const sonuc = await okut(etkinlikId, kisi.id, kod);
  if (sonuc === "yok") return cevapla({ sonuc: "yok" }, 404);
  if (sonuc.sonuc === "kapali") return cevapla({ sonuc: "kapali", neden: kapaliYazisi(sonuc.engel, sonuc.baslangic) });
  // Alanlar tek tek yazılır, işleme eklenen yeni bir bilgi kendiliğinden dışarı çıkmaz.
  const { sayac } = sonuc;
  if (sonuc.sonuc === "gecerli") return cevapla({ sonuc: "gecerli", ad: sonuc.ad, sayac });
  if (sonuc.sonuc !== "kullanilmis") return cevapla({ sonuc: sonuc.sonuc, sayac });
  const { ad, ilkGiris, simdi } = sonuc;
  return cevapla({
    sonuc: "kullanilmis",
    ad,
    // Geçen süre sunucuda hesaplanır, görevlinin telefonunun saati yanlış olabilir.
    ...(ilkGiris && { ilkGiris: kisaTarih(turkiyeSaati(ilkGiris)), gecen: gecenSure(simdi.valueOf() - ilkGiris.valueOf()) }),
    sayac,
  });
}

const sureYaz = new Intl.RelativeTimeFormat("tr");

/** "10 saniye önce", "3 dakika önce" */
function gecenSure(ms: number): string {
  const saniye = Math.max(1, Math.floor(ms / 1000));
  if (saniye < 60) return sureYaz.format(-saniye, "second");
  if (saniye < 3600) return sureYaz.format(-Math.floor(saniye / 60), "minute");
  if (saniye < 86_400) return sureYaz.format(-Math.floor(saniye / 3600), "hour");
  return sureYaz.format(-Math.floor(saniye / 86_400), "day");
}
