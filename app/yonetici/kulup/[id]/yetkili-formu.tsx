"use client";

import { useActionState } from "react";
import { BASARI_KUTUSU, HATA_KUTUSU } from "../../../../tasarim/bicimler.ts";
import { Button } from "../../../../tasarim/ui/button.tsx";
import { Input } from "../../../../tasarim/ui/input.tsx";
import type { YetkiliDurumu } from "../../eylemler.ts";

/** E-postayla yetkili atama. Yazılanı sunucu düzeltir, bu yüzden tarayıcının e-posta kontrolü kullanılmaz. */
export function YetkiliFormu({
  eylem,
  yetkililer,
}: {
  eylem: (onceki: YetkiliDurumu, form: FormData) => Promise<YetkiliDurumu>;
  /** Kulübün şu anki yetkililerinin e-postaları. */
  yetkililer: string[];
}) {
  const [durum, gonder, bekliyor] = useActionState(eylem, {});
  // Yetkisi sonradan kaldırılan kişi için "artık yetkili" yazısı kalmasın.
  const halaYetkili = durum.yetkili !== undefined && yetkililer.includes(durum.yetkili);

  return (
    <form action={gonder} className="flex flex-col gap-3">
      <label htmlFor="eposta" className="font-medium">
        Yetkili yapılacak kişinin e-postası
      </label>
      <Input
        id="eposta"
        name="eposta"
        inputMode="email"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={durum.eposta}
        readOnly={bekliyor}
        aria-invalid={Boolean(durum.hata)}
        aria-describedby="eposta-aciklama eposta-sonuc"
      />
      <p id="eposta-aciklama">Kişi siteye önce bir kez Google ile giriş yapmış olmalı.</p>
      <div id="eposta-sonuc" aria-live="polite" className="wrap-anywhere">
        {durum.hata && <p className={HATA_KUTUSU}>{durum.hata}</p>}
        {durum.sonuc && halaYetkili && <p className={BASARI_KUTUSU}>{durum.sonuc}</p>}
      </div>
      <Button disabled={bekliyor}>Yetkili yap</Button>
    </form>
  );
}
