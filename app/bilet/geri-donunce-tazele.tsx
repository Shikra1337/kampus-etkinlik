"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useEffect } from "react";
import { biletiTazele } from "./eylemler.ts";

/**
 * Bilet başka sekmede ya da cihazda değişmiş olabilir. Kişi sayfaya dönünce ve internet gelince güncel haline bakılır.
 * `router.refresh()` kullanılmaz: internet yoksa tarayıcının hata sayfasını açar ve QR kaybolur. Sunucu işlemi hata
 * verince ekran olduğu gibi kalır.
 */
export function GeriDonunceTazele({ biletId, iz }: { biletId: string; iz: string }) {
  useEffect(() => {
    let bekleyen: ReturnType<typeof setTimeout>;
    const tazele = () => {
      if (document.hidden) return;
      // Dönüşte tarayıcı birkaç olayı birden bildirir, hepsi için bir kez sorulur.
      clearTimeout(bekleyen);
      bekleyen = setTimeout(async () => {
        try {
          await biletiTazele(biletId, iz);
        } catch (hata) {
          // Sayfa açıkken sitenin yeni sürümü yayınlandıysa eski sayfanın işlemi tanınmaz. Sunucu cevap verdiğine
          // göre internet vardır, sayfa baştan yüklenebilir.
          if (unstable_isUnrecognizedActionError(hata)) window.location.reload();
        }
      }, 100);
    };
    // Site içinde geri gelince de buradan başlar: Next, sayfanın sakladığı eski halini gösterir.
    tazele();
    document.addEventListener("visibilitychange", tazele);
    window.addEventListener("pageshow", tazele);
    window.addEventListener("focus", tazele);
    window.addEventListener("online", tazele);
    return () => {
      clearTimeout(bekleyen);
      document.removeEventListener("visibilitychange", tazele);
      window.removeEventListener("pageshow", tazele);
      window.removeEventListener("focus", tazele);
      window.removeEventListener("online", tazele);
    };
  }, [biletId, iz]);
  return null;
}
