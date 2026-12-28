import type { biletiGetir } from "../../bilet/islemler.ts";
import { turkiyeSaati, uzunTarih } from "../../etkinlik/zaman.ts";
import { UYARI_KUTUSU } from "../../tasarim/bicimler.ts";

type Degisiklikler = NonNullable<Awaited<ReturnType<typeof biletiGetir>>>["degisiklikler"];

const ALAN = { yer: "Yer", baslangic: "Başlangıç", bitis: "Bitiş" };
/** Yılı da yazar: etkinlik bir yıl ertelenirse eski ve yeni tarih aynı görünmesin. */
const yaz = (deger: string | Date) => (typeof deger === "string" ? deger : uzunTarih(turkiyeSaati(deger)));

/** Kayıttan beri değişen yer ve saatler, eskisi ve yenisi yan yana. */
export function DegisiklikUyarisi({ degisiklikler }: { degisiklikler: Degisiklikler }) {
  if (degisiklikler.length === 0) return null;
  return (
    <section aria-label="Değişiklik" className={`${UYARI_KUTUSU} flex flex-col gap-3`}>
      <h2 className="font-bold">Kaydolduktan sonra etkinlik değişti</h2>
      {degisiklikler.map(({ alan, eski, yeni }) => (
        <div key={alan}>
          <h3 className="text-sm font-medium">{ALAN[alan]}</h3>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-sm">Eski</dt>
              <dd className="wrap-anywhere">{yaz(eski)}</dd>
            </div>
            <div>
              <dt className="text-sm">Yeni</dt>
              <dd className="font-bold wrap-anywhere">{yaz(yeni)}</dd>
            </div>
          </dl>
        </div>
      ))}
    </section>
  );
}
