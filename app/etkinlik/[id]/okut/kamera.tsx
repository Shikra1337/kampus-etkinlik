"use client";

import jsQR from "jsqr";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { TOKEN } from "../../../../bilet/token.ts";

/** Okunmuş ve henüz kadrajdan çıkmamış QR'lar. Değer, QR'ın kaç milisaniyedir görünmediğidir. */
export type OkunanQrlar = Map<string, number>;

const KARE_ARASI = 100;
/** QR bu kadar görünmezse kadrajdan çıkmış sayılır. Titreyen elin bulanık karesi sayılmasın diye çok kısa değildir. */
const CIKMA_SURESI = 1500;
/** Kamera yeni açılınca görüntü önce karanlık ve bulanıktır, bu sırada görünmeyen QR çıkmış sayılmaz. */
const NETLESME_SURESI = 1500;
/** Kamera açıldığı halde görüntü gelmezse. */
const GORUNTU_BEKLEME = 8000;
/** Telefon kilidi açılınca kamera hemen hazır olmayabilir. */
const DENEME_SAYISI = 3;
const DENEME_ARASI = 700;
/** Okunan karenin kenarı. Daha büyüğü eski telefonda yavaşlar. */
const KENAR = 640;

const DURUM = {
  aciliyor: "Kamera açılıyor… Sorulursa izin ver.",
  acik: "Biletin QR'ını kameraya göster.",
  ayni: "Bu QR az önce denendi. Yeniden okutmak için bir an çek.",
};

function acilamamaNedeni(hata: unknown): string {
  const ad = hata instanceof Error ? hata.name : "";
  if (ad === "NotAllowedError" || ad === "SecurityError") {
    return "Kamera izni verilmedi. Kodu elle yaz ya da tarayıcının ayarlarından bu siteye kamera izni ver.";
  }
  if (ad === "NotFoundError") return "Kamera bulunamadı. Kodu elle yaz.";
  if (ad === "NotSupportedError") return "Bu tarayıcı kamerayı açamıyor. Kodu elle yaz.";
  return "Kamera açılamadı, başka bir uygulama kullanıyor olabilir. Kodu elle yaz.";
}
const YENIDEN_DENENMEZ = ["NotAllowedError", "SecurityError", "NotFoundError", "NotSupportedError"];

/** Ekranda görünen kareyi, yani görüntünün ortasını okur. QR'ın içindeki yazı ne olursa olsun yalnızca yazıdır. */
function qrOku(video: HTMLVideoElement, tuval: CanvasRenderingContext2D): string | null {
  const { videoWidth: en, videoHeight: boy } = video;
  const kenar = Math.min(en, boy);
  tuval.drawImage(video, (en - kenar) / 2, (boy - kenar) / 2, kenar, kenar, 0, 0, KENAR, KENAR);
  const qr = jsQR(tuval.getImageData(0, 0, KENAR, KENAR).data, KENAR, KENAR, { inversionAttempts: "dontInvert" });
  // Yazıya çevrilemeyen bir QR da okunmuş sayılır, bilet değildir.
  return qr && (qr.data || qr.binaryData.join() || null);
}

/**
 * Arka kamerayı açar ve QR okur. Görüntü telefondan çıkmaz ve kaydedilmez, `okundu` yalnızca biletin token'ını alır.
 * Bilet olmayan QR'ın içindeki yazı da çıkmaz: `okundu` boş yazı alır, sunucu buna "Geçersiz" der.
 *
 * Kamera, sayfadan çıkınca (Next sayfayı saklasa da) ve telefon kilitlenince gerçekten kapanır, dönünce yeniden açılır.
 */
export function Kamera(props: {
  /** Sonuç ekranda: kamera açık kalır, görünmez ve okumaz. */
  gizli: boolean;
  bekliyor: boolean;
  okunanlar: RefObject<OkunanQrlar>;
  okundu: (kod: string) => void;
  acilamadi: (neden: string) => void;
}) {
  const { gizli, bekliyor } = props;
  const video = useRef<HTMLVideoElement>(null);
  const [durum, setDurum] = useState<keyof typeof DURUM>("aciliyor");

  const acilamadi = useEffectEvent((hata: unknown) => props.acilamadi(acilamamaNedeni(hata)));
  /** Bir kareye bakar. `gecen`, önceki kareden beri geçen süredir. */
  const bak = useEffectEvent((ekran: HTMLVideoElement, tuval: CanvasRenderingContext2D, gecen: number, net: boolean) => {
    if (gizli || bekliyor) return;
    const okunanlar = props.okunanlar.current;
    const qr = qrOku(ekran, tuval);
    for (const [eski, gorunmedi] of okunanlar) {
      if (eski === qr) okunanlar.set(eski, 0);
      else if (net && gorunmedi + gecen >= CIKMA_SURESI) okunanlar.delete(eski);
      else if (net) okunanlar.set(eski, gorunmedi + gecen);
    }
    if (qr === null) return setDurum("acik");
    if (okunanlar.has(qr)) return setDurum("ayni");
    okunanlar.set(qr, 0);
    // Hemen çizilir, sonuç gelene kadar başka kareye bakılmaz.
    flushSync(() => {
      setDurum("acik");
      props.okundu(TOKEN.test(qr) ? qr : "");
    });
  });

  useEffect(() => {
    const ekran = video.current!;
    const tuval = Object.assign(document.createElement("canvas"), { width: KENAR, height: KENAR }).getContext("2d", {
      willReadFrequently: true,
    })!;
    let akis: MediaStream | null = null;
    let sayac: ReturnType<typeof setTimeout> | undefined;
    let calisiyor = false;
    /** Kapanınca artar. İzin penceresi açıkken sayfadan çıkıldıysa geç açılan kamera buradan anlaşılır. */
    let sira = 0;

    const kapat = () => {
      calisiyor = false;
      sira++;
      clearTimeout(sayac);
      for (const iz of akis?.getTracks() ?? []) iz.stop();
      akis = null;
      ekran.srcObject = null;
      setDurum("aciliyor");
    };

    const oku = () => {
      const acilis = performance.now();
      let ilkGoruntu = 0;
      let onceki = acilis;
      const kare = () => {
        const simdi = performance.now();
        if (ekran.readyState >= ekran.HAVE_CURRENT_DATA && ekran.videoWidth > 0) {
          if (!ilkGoruntu) setDurum("acik");
          ilkGoruntu ||= simdi;
          // Sonuç ekrandayken geçen süre sayılmaz: iki kare arası uzunsa arada bakılmamıştır.
          bak(ekran, tuval, Math.min(simdi - onceki, 3 * KARE_ARASI), simdi - ilkGoruntu > NETLESME_SURESI);
        } else if (!ilkGoruntu && simdi - acilis > GORUNTU_BEKLEME) {
          kapat();
          return acilamadi(null);
        }
        onceki = simdi;
        sayac = setTimeout(kare, KARE_ARASI);
      };
      kare();
    };

    const ac = async (deneme = 1) => {
      if (calisiyor || document.visibilityState === "hidden") return;
      calisiyor = true;
      const benim = ++sira;
      try {
        // Adres https değilse ya da tarayıcı çok eskiyse hiç yoktur.
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotSupportedError");
        const gelen = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (benim !== sira) {
          for (const iz of gelen.getTracks()) iz.stop();
          return;
        }
        akis = gelen;
        // Kamerayı telefon kapattı ya da izin geri alındı.
        gelen.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (benim !== sira) return;
          kapat();
          sayac = setTimeout(ac, DENEME_ARASI);
        });
        ekran.srcObject = gelen;
        ekran.play().catch(() => {}); // Görüntü gelmezse `oku` fark eder.
        oku();
      } catch (hata) {
        if (benim !== sira) return;
        kapat();
        const kesin = hata instanceof Error && YENIDEN_DENENMEZ.includes(hata.name);
        if (kesin || deneme >= DENEME_SAYISI) return acilamadi(hata);
        sayac = setTimeout(() => void ac(deneme + 1), DENEME_ARASI);
      }
    };

    const gorunurluk = () => {
      if (document.visibilityState === "hidden") kapat();
      else void ac();
    };
    const don = () => void ac();
    void ac();
    document.addEventListener("visibilitychange", gorunurluk);
    window.addEventListener("pagehide", kapat);
    window.addEventListener("pageshow", don);
    return () => {
      document.removeEventListener("visibilitychange", gorunurluk);
      window.removeEventListener("pagehide", kapat);
      window.removeEventListener("pageshow", don);
      kapat();
    };
  }, []);

  // iPhone görünmeyen görüntüyü durdurabilir.
  useEffect(() => {
    if (!gizli) video.current?.play().catch(() => {});
  }, [gizli]);

  return (
    <div className={gizli ? "hidden" : "flex flex-col gap-3"}>
      <div className="relative aspect-square w-full overflow-hidden rounded-4xl bg-yazi">
        <video ref={video} muted playsInline autoPlay aria-label="Kamera görüntüsü" className="size-full object-cover" />
        <div aria-hidden="true" className="absolute inset-[15%] rounded-3xl border-4 border-white/80" />
      </div>
      <p role="status" className="min-h-14 text-center text-lg font-medium">
        {bekliyor ? "Kontrol ediliyor…" : DURUM[durum]}
      </p>
    </div>
  );
}
