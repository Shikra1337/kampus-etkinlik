import Link from "next/link";
import { oturumdakiKisi } from "../giris/oturum.ts";
import { kisininKulupleri } from "../kulup/islemler.ts";
import { ANA_DUGME, IKINCI_DUGME, LINK } from "../tasarim/bicimler.ts";

export async function HesapDurumu() {
  const kisi = await oturumdakiKisi();
  const kulupler = kisi ? await kisininKulupleri(kisi.id) : [];
  const [yol, yazi] = !kisi
    ? ["/giris", "Giriş yap"]
    : kisi.ad === null
      ? ["/ad-onayi", "Adını onayla"]
      : ["/profil", kisi.ad];
  return (
    <>
      <Link href={yol} className={kisi?.ad ? IKINCI_DUGME : ANA_DUGME}>
        {yazi}
      </Link>
      {kulupler.length > 0 && (
        <Link href="/kulup" className={LINK}>
          Kulüplerim
        </Link>
      )}
      {kisi?.yonetici && (
        <Link href="/yonetici" className={LINK}>
          Yönetici
        </Link>
      )}
    </>
  );
}
