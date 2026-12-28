import type { Metadata } from "next";
import Link from "next/link";
import { linktenGorunen } from "../../../kulup/yetki.ts";
import { Button } from "../../../tasarim/ui/button.tsx";
import { EtkinlikGorunumu, etkinlikBasligi, HERKESE } from "../../etkinlik/etkinlik-gorunumu.tsx";
import { Kayit } from "../../etkinlik/kayit.tsx";

/** Aynı kurallar next.config.ts'te başlık olarak da vardır. Buradakiler site içinden geçilince de geçerlidir. */
export async function generateMetadata({ params }: PageProps<"/link/[kod]">): Promise<Metadata> {
  return {
    ...etkinlikBasligi(await linktenGorunen((await params).kod)),
    robots: { index: false },
    referrer: "no-referrer",
  };
}

// Sayfanın tamamı veritabanına bağlı, bu yüzden önceden hazırlanacak bir parçası yok.
export const instant = false;

/** Linkli etkinliğin herkese görünen hali. Yetkili de burada herkesin gördüğünü görür, normal adresten yönetir. */
export default async function LinkliEtkinlikSayfasi({ params }: PageProps<"/link/[kod]">) {
  const { kod } = await params;
  const etkinlik = await linktenGorunen(kod);
  const { id, asama, yetkili } = etkinlik;
  return (
    <EtkinlikGorunumu
      etkinlik={etkinlik}
      geri
      not={asama === "taslak" ? "Bu link, etkinlik yayınlanana kadar yalnızca kulübün yetkililerine açılır." : HERKESE[asama]}
      kayit={<Kayit etkinlik={etkinlik} adres={{ kod }} />}
    >
      {yetkili && (
        <Button asChild variant="outline">
          <Link href={`/etkinlik/${id}`}>Etkinliği yönet</Link>
        </Button>
      )}
    </EtkinlikGorunumu>
  );
}
