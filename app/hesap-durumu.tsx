import Link from "next/link";
import { oturumdakiKisi } from "../giris/oturum.ts";

export async function HesapDurumu() {
  const kisi = await oturumdakiKisi();
  const [yol, yazi] = !kisi
    ? ["/giris", "Giriş yap"]
    : kisi.ad === null
      ? ["/ad-onayi", "Adını onayla"]
      : ["/profil", kisi.ad];
  return (
    <Link href={yol} className="underline">
      {yazi}
    </Link>
  );
}
