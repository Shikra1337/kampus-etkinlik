import Link from "next/link";
import { oturumdakiKisi } from "../giris/oturum.ts";

export async function HesapDurumu() {
  const kisi = await oturumdakiKisi();
  return (
    <Link href={kisi ? "/profil" : "/giris"} className="underline">
      {kisi ? kisi.ad : "Giriş yap"}
    </Link>
  );
}
