"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { girisYolu } from "../../../../giris/donus.ts";
import type { OkutmaCevabi, Sayac } from "../../../../kapi/kurallar.ts";
import { Button } from "../../../../tasarim/ui/button.tsx";
import { Input } from "../../../../tasarim/ui/input.tsx";
import { kapaliOkutmayiTazele, okutmaSayaci } from "../../eylemler.ts";
import { Kamera, type OkunanQrlar } from "./kamera.tsx";

type Cevap = OkutmaCevabi | { sonuc: "baglanti" };
type BiletSonucu = Exclude<Cevap["sonuc"], "kapali" | "giris" | "yok">;

const TANINAN: Record<OkutmaCevabi["sonuc"], true> = {
  gecerli: true,
  kullanilmis: true,
  gecersiz: true,
  iptal: true,
  baska: true,
  kapali: true,
  giris: true,
  yok: true,
};
const EN_COK_BEKLEME = 10_000;

/**
 * Cevap gelmezse, gecikirse ya da tanınmazsa "baglanti" döner. Kampüs Wi-Fi'ının giriş sayfası da istekleri kendi
 * sayfasıyla cevaplayabilir, bu yüzden yalnızca bilinen sonuçlara güvenilir. Süre dolunca istek bırakılır, geç gelen
 * cevap sonraki biletin sonucu sanılamaz.
 */
async function okut(etkinlikId: string, kod: string, istek: AbortController): Promise<Cevap> {
  const sure = setTimeout(() => istek.abort(), EN_COK_BEKLEME);
  try {
    const yanit = await fetch("/api/okut", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ etkinlikId, kod }),
      signal: istek.signal,
    });
    const cevap: OkutmaCevabi | null = await yanit.json();
    if (cevap && Object.hasOwn(TANINAN, cevap.sonuc)) return cevap;
  } catch {
    // Aşağıdaki cevap döner.
  } finally {
    clearTimeout(sure);
  }
  return { sonuc: "baglanti" };
}

/**
 * Sayfa her açıldığında ve sayfaya her dönüldüğünde çalışır. Tarayıcının geri ve ileri tuşlarıyla dönünce Next eski
 * sayıları gösterir. Telefon kilitlenip açılınca çalışmaz. İnternet yoksa ekran olduğu gibi kalır.
 */
function useDonunce(islem: () => Promise<void>) {
  const calistir = useEffectEvent(() => void islem().catch(() => {}));
  useEffect(() => {
    const goster = (olay: PageTransitionEvent) => {
      if (olay.persisted) calistir();
    };
    calistir();
    window.addEventListener("pageshow", goster);
    return () => window.removeEventListener("pageshow", goster);
  }, []);
}

/** Yalnızca okutması kapalı açılan sayfada durur. Açık sayfa yenilenseydi ekrandaki sonuç kaybolabilirdi. */
export function KapaliyiTazele({ etkinlikId }: { etkinlikId: string }) {
  useDonunce(() => kapaliOkutmayiTazele(etkinlikId));
  return null;
}

/** Bu sırada bilet okutulduysa ekrandaki sayı daha yenidir. */
const yenisi = (gelen: Sayac) => (ekrandaki: Sayac) => (gelen.girdi >= ekrandaki.girdi ? gelen : ekrandaki);

/**
 * Kamera ya da kod alanı, sonra sonucu. Sonuç ekrandayken ikisi de görünmez, "Sıradaki"ye basmadan yeni bilet
 * okutulmaz. İkisi de aynı işlemi kullanır.
 */
export function Okutma({ etkinlikId, ilkSayac }: { etkinlikId: string; ilkSayac: Sayac }) {
  const [kamerada, setKamerada] = useState(true);
  /** Kameranın neden açılamadığı. Görevli kod alanına kendisi geçtiyse boştur. */
  const [neden, setNeden] = useState("");
  const [kod, setKod] = useState("");
  const [cevap, setCevap] = useState<Cevap | null>(null);
  const [bekliyor, setBekliyor] = useState(false);
  const [sayac, setSayac] = useState(ilkSayac);
  // Linkle dönünce Next bu ekranı saklamış olur, yeni sayı sayfayla birlikte gelir.
  const [sayfadaki, setSayfadaki] = useState(ilkSayac);
  if (sayfadaki !== ilkSayac) {
    setSayfadaki(ilkSayac);
    setSayac(yenisi(ilkSayac));
  }
  useDonunce(async () => setSayac(yenisi(await okutmaSayaci(etkinlikId))));
  const alan = useRef<HTMLInputElement>(null);
  /** Cevabı beklenen istek. Sayfadan çıkılınca boşalır, geç gelen cevap buradan anlaşılır. */
  const bekleyen = useRef<AbortController | null>(null);
  /** "Yeniden dene" bunu yeniden gönderir. */
  const sonKod = useRef("");
  const okunanlar = useRef<OkunanQrlar>(new Map());

  // Next, çıkılan sayfayı gizleyip saklar; tarayıcı da başka siteye geçilince saklayabilir (pagehide). Ekran çıkarken
  // boşaltılır, yoksa görevli dönünce eski "Geçerli"yi sıradaki biletin sonucu sanardı. Telefon kilitlenince ya da
  // başka uygulamaya geçince bunların hiçbiri olmaz, sonuç ekranda kalır.
  useLayoutEffect(() => {
    const bosalt = () => {
      // Sonucu hiç görülmeyen bilet, dönünce hemen yeniden okunabilsin.
      if (bekleyen.current) okunanlar.current.clear();
      bekleyen.current?.abort();
      bekleyen.current = null;
      setKod("");
      setCevap(null);
      setBekliyor(false);
    };
    const kamerayaDon = () => {
      setKamerada(true);
      setNeden("");
    };
    const hazirla = (olay?: PageTransitionEvent) => {
      // Çıkarken değil dönünce: sayfa kapanırken kamera yeniden açılmasın.
      if (olay?.persisted) kamerayaDon();
      alan.current?.focus();
    };
    // Tarayıcı ekranı bu olaydan hemen sonra saklar, boş hali o ana kadar çizilmiş olmalıdır.
    const cik = () => flushSync(bosalt);
    hazirla();
    window.addEventListener("pagehide", cik);
    window.addEventListener("pageshow", hazirla);
    return () => {
      window.removeEventListener("pagehide", cik);
      window.removeEventListener("pageshow", hazirla);
      bosalt();
      kamerayaDon();
    };
  }, []);

  async function gonder(gonderilen: string) {
    // Düğmeye hızlıca iki kez basılırsa ikinci istek, geçerli bileti "zaten kullanıldı" gösterirdi.
    if (bekleyen.current) return;
    const istek = new AbortController();
    bekleyen.current = istek;
    sonKod.current = gonderilen;
    setCevap(null);
    setBekliyor(true);
    const gelen = await okut(etkinlikId, gonderilen, istek);
    // Bu sırada sayfadan çıkıldı.
    if (bekleyen.current !== istek) return;
    bekleyen.current = null;
    // Oturum bitti ya da yetki alındı: gerisini sunucunun açacağı sayfa anlatır.
    if (gelen.sonuc === "giris") return window.location.assign(girisYolu(`/etkinlik/${etkinlikId}/okut`));
    if (gelen.sonuc === "yok") return window.location.reload();
    // Hemen çizilir, kamera arada bir kare daha okuyamaz.
    flushSync(() => {
      setBekliyor(false);
      setCevap(gelen);
      if ("sayac" in gelen) setSayac(gelen.sayac);
    });
  }

  function siradaki() {
    // iPhone klavyeyi yalnızca dokunma sırasında açar. Alan bu yüzden hemen çizilir ve hemen seçilir.
    flushSync(() => {
      setKod("");
      setCevap(null);
    });
    alan.current?.focus();
  }

  function elleYaz() {
    flushSync(() => setKamerada(false));
    alan.current?.focus();
  }

  if (cevap?.sonuc === "kapali") {
    return (
      <>
        <SayacYazisi {...sayac} />
        <KapaliKutusu neden={`Bu bilet okutulmadı. ${cevap.neden}`} />
      </>
    );
  }
  const sonuc = cevap && cevap.sonuc !== "giris" && cevap.sonuc !== "yok" ? cevap : null;
  // Sonuç ekrandayken kamera açık kalır ama okumaz. Kapansaydı "Sıradaki" her seferinde açılmasını beklerdi.
  const kamera = kamerada && (
    <Kamera
      key="kamera"
      gizli={sonuc !== null}
      bekliyor={bekliyor}
      okunanlar={okunanlar}
      okundu={(okunan) => void gonder(okunan)}
      acilamadi={(yazi) => {
        setKamerada(false);
        setNeden(yazi);
      }}
    />
  );
  if (sonuc) {
    return (
      <>
        <SayacYazisi {...sayac} />
        {kamera}
        <Sonuc cevap={sonuc} />
        <div className="sticky bottom-0 flex flex-col gap-3 bg-white pt-1 pb-5">
          {sonuc.sonuc === "baglanti" && (
            <Button variant="outline" onClick={() => void gonder(sonKod.current)} className="min-h-14 text-lg">
              Yeniden dene
            </Button>
          )}
          <Button onClick={siradaki} className="min-h-18 text-2xl">
            Sıradaki
          </Button>
        </div>
      </>
    );
  }
  if (kamerada) {
    return (
      <>
        <SayacYazisi {...sayac} />
        {kamera}
        <Button variant="outline" onClick={elleYaz} className="min-h-14 text-lg">
          Kodu elle yaz
        </Button>
      </>
    );
  }
  return (
    <>
      <SayacYazisi {...sayac} />
      {neden && (
        <p role="status" className="rounded-2xl bg-muted px-4 py-3 font-medium">
          {neden}
        </p>
      )}
      <form
        onSubmit={(olay) => {
          olay.preventDefault();
          if (kod.trim()) void gonder(kod);
          else alan.current?.focus();
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor="bilet-kodu" className="text-lg font-medium">
          Bilet kodu
        </label>
        {/* Kutunun adı (name) bilerek yoktur: sayfa tam yüklenmeden gönderilirse tarayıcı kodu adrese yazardı. */}
        <Input
          ref={alan}
          id="bilet-kodu"
          value={kod}
          onChange={(olay) => setKod(olay.target.value)}
          readOnly={bekliyor}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          aria-describedby="bilet-kodu-bilgi"
          className="min-h-20 px-2 text-center font-baslik text-[min(7vw,1.875rem)] font-bold"
        />
        <p id="bilet-kodu-bilgi" className="text-sm text-muted-foreground">
          QR&apos;ın altında yazan 8 karakter. Küçük harf ve boşluk fark etmez.
        </p>
        <Button disabled={bekliyor} className="min-h-18 text-2xl">
          {bekliyor ? "Kontrol ediliyor…" : "Kontrol et"}
        </Button>
      </form>
      <Button
        variant="outline"
        disabled={bekliyor}
        onClick={() => {
          setKod("");
          setNeden("");
          setKamerada(true);
        }}
        className="min-h-14 text-lg"
      >
        Kamerayla okut
      </Button>
    </>
  );
}

export function SayacYazisi({ girdi, kayitli }: Sayac) {
  return (
    <p className="text-lg">
      <strong className="font-baslik text-2xl">
        {girdi} / {kayitli}
      </strong>{" "}
      giriş yaptı
    </p>
  );
}

/** Rengi yoktur, bilet sonucu sanılmasın. */
export function KapaliKutusu({ neden }: { neden: string }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-4xl border-2 border-yazi px-5 py-6">
      <h2 className="font-baslik text-xl font-bold">Okutma kapalı</h2>
      <p className="text-lg">{neden}</p>
      {/* Bilerek düz link: sayfa sunucudan baştan yüklenir, açılış saati geldiyse kod alanı çıkar. */}
      <a href="" className="inline-flex min-h-11 items-center self-start font-medium underline underline-offset-4">
        Sayfayı yenile
      </a>
    </div>
  );
}

const TIK = <path d="M4 13l5 5L20 6" />;
const UNLEM = <path d="M12 4v10M12 19v.5" />;
const CARPI = <path d="M5 5l14 14M19 5L5 19" />;
const KOPUK = <path d="M3 9a13 13 0 0 1 18 0M7 13.5a7 7 0 0 1 10 0M12 18.5v.5M4 20L20 4" />;

const GORUNUM: Record<BiletSonucu, { renk: string; simge: ReactNode; baslik: string; aciklama?: string }> = {
  gecerli: { renk: "bg-green-700 text-white", simge: TIK, baslik: "Geçerli" },
  kullanilmis: { renk: "bg-yellow-400 text-yazi", simge: UNLEM, baslik: "Zaten kullanıldı" },
  gecersiz: {
    renk: "bg-red-700 text-white",
    simge: CARPI,
    baslik: "Geçersiz",
    aciklama: "Kodu doğru yazdıysan öğrenciden bilet sayfasını yeniden açmasını iste.",
  },
  iptal: { renk: "bg-red-700 text-white", simge: CARPI, baslik: "İptal edilmiş", aciklama: "Bu biletin kaydı iptal edilmiş." },
  baska: { renk: "bg-red-700 text-white", simge: CARPI, baslik: "Bu bilet başka etkinliğe ait" },
  baglanti: {
    renk: "bg-neutral-600 text-white",
    simge: KOPUK,
    baslik: "Bağlantı yok, bilet kontrol edilemedi",
    aciklama: "Bilet geçerli sayılmaz. İnternet gelince yeniden dene.",
  },
};

function Sonuc({ cevap }: { cevap: Extract<Cevap, { sonuc: BiletSonucu }> }) {
  const { renk, simge, baslik, aciklama } = GORUNUM[cevap.sonuc];
  return (
    <div
      role="alert"
      data-sonuc={cevap.sonuc}
      className={`flex flex-1 flex-col items-center justify-center gap-3 rounded-4xl px-5 py-6 text-center ${renk}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-24 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {simge}
      </svg>
      <h2 className="font-baslik text-2xl leading-tight font-bold">{baslik}</h2>
      {"ad" in cevap && cevap.ad && <p className="max-w-full text-4xl leading-tight font-bold wrap-anywhere">{cevap.ad}</p>}
      {"gecen" in cevap && (
        <p className="text-xl font-medium">
          İlk giriş: {cevap.ilkGiris}
          <br />
          {cevap.gecen}
        </p>
      )}
      {aciklama && <p className="text-lg">{aciklama}</p>}
    </div>
  );
}
