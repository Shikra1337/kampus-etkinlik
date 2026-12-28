"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "../../tasarim/ui/button.tsx";
import { Input } from "../../tasarim/ui/input.tsx";

const degismez = () => () => {};

/** Linkli etkinliğin adresi. Kopyalama çalışmazsa (izin yoksa ya da site HTTPS değilse) link seçilir. */
export function LinkKutusu({ yol, bilgi }: { yol: string; bilgi: string }) {
  const kimlik = useId();
  const kutu = useRef<HTMLInputElement>(null);
  const [sonuc, setSonuc] = useState("");
  // Sitenin adresini tarayıcı bilir, sunucudan gelen ilk halinde yalnızca yol yazar.
  const site = useSyncExternalStore(degismez, () => window.location.origin, () => "");

  async function kopyala() {
    try {
      await navigator.clipboard.writeText(site + yol);
      setSonuc("Kopyalandı");
    } catch {
      kutu.current?.focus();
      kutu.current?.select();
      setSonuc("Kopyalanamadı. Link seçili, elle kopyala.");
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <label htmlFor={kimlik} className="font-medium">
        Etkinliğin linki
      </label>
      <Input
        ref={kutu}
        id={kimlik}
        readOnly
        value={site + yol}
        aria-describedby={`${kimlik}-bilgi`}
        onFocus={(olay) => olay.target.select()}
      />
      <p id={`${kimlik}-bilgi`} className="text-sm text-muted-foreground">
        {bilgi}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="button" onClick={kopyala}>
          Linki kopyala
        </Button>
        <p aria-live="polite" className="font-medium">
          {sonuc}
        </p>
      </div>
    </div>
  );
}
