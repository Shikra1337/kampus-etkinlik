import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "../db/index.ts";
import { girisAyari, type GirisAyari } from "./ayar.ts";
import { girisSecenekleri } from "./kur.ts";

function kur(ayar: GirisAyari) {
  return betterAuth({ ...girisSecenekleri(ayar, getDb()), plugins: [nextCookies()] });
}

let giris: ReturnType<typeof kur> | undefined;

/** İlk çağrıda kurulur. Giriş ayarları bu ortamda yoksa null döner. */
export function getGiris() {
  if (!giris) {
    const ayar = girisAyari(process.env);
    if (!ayar) return null;
    giris = kur(ayar);
  }
  return giris;
}
