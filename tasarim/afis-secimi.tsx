"use client";

import { useId } from "react";
import { AfisSekli } from "./afis.tsx";
import { RENKLER, SEKILLER, type RenkAnahtari, type SekilAnahtari } from "./afis-sekilleri.tsx";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group.tsx";

const RENK_ANAHTARLARI = Object.keys(RENKLER) as RenkAnahtari[];

/** Kulüp ve etkinlik formlarındaki renk ve şekil seçimi. Seçim, formla `renk` ve `sekil` olarak gider. */
export function AfisSecimi({
  renk,
  sekil,
  renkSec,
  sekilSec,
}: {
  renk: RenkAnahtari;
  sekil: SekilAnahtari;
  renkSec: (renk: RenkAnahtari) => void;
  sekilSec: (sekil: SekilAnahtari) => void;
}) {
  const kimlik = useId();
  return (
    <>
      <input type="hidden" name="renk" value={renk} />
      <input type="hidden" name="sekil" value={sekil} />

      <div className="flex flex-col gap-3">
        <p id={`${kimlik}-renk`} className="font-medium">
          Renk
        </p>
        <RadioGroup
          aria-labelledby={`${kimlik}-renk`}
          value={renk}
          onValueChange={(deger) => renkSec(deger as RenkAnahtari)}
          className="flex flex-wrap gap-3.5"
        >
          {RENK_ANAHTARLARI.map((anahtar) => (
            <RadioGroupItem
              key={anahtar}
              value={anahtar}
              aria-label={RENKLER[anahtar].ad}
              className="h-11 w-11.5"
              style={{ backgroundColor: RENKLER[anahtar].zemin }}
            />
          ))}
        </RadioGroup>
      </div>

      <div className="flex flex-col gap-3">
        <p id={`${kimlik}-sekil`} className="font-medium">
          Şekil
        </p>
        <RadioGroup
          aria-labelledby={`${kimlik}-sekil`}
          value={sekil}
          onValueChange={(deger) => sekilSec(deger as SekilAnahtari)}
          className="grid grid-cols-4 gap-x-3.5 gap-y-4 md:grid-cols-6"
        >
          {SEKILLER.map(({ anahtar, ad: sekilAdi }) => (
            <label key={anahtar} className="flex min-w-0 cursor-pointer flex-col items-center gap-2 text-center text-xs font-medium">
              <RadioGroupItem
                value={anahtar}
                className="flex aspect-5/4 w-full scroll-mt-52 items-end justify-end"
                style={{ backgroundColor: RENKLER[renk].zemin }}
              >
                <span className="flex size-full items-end justify-end overflow-hidden rounded-[inherit]">
                  <AfisSekli sekil={anahtar} renk={renk} className="w-[90%]" />
                </span>
              </RadioGroupItem>
              {sekilAdi}
            </label>
          ))}
        </RadioGroup>
      </div>
    </>
  );
}
