// Bağlantı adresleri şifre içerir: buradaki hiçbir hata mesajı adresin kendisini yazmaz.

type Ortam = Record<string, string | undefined>;

function coz(adres: string): URL {
  // new URL() hatası adresi içinde taşır, bu yüzden dışarı verilmez.
  const url = URL.canParse(adres) ? new URL(adres) : null;
  if (!url || !/^postgres(ql)?:$/.test(url.protocol) || !url.hostname) {
    throw new Error("Bağlantı adresi okunamadı. postgresql:// ile başlayan adresin tamamı gerekli.");
  }
  return url;
}

/** Adresi sürücünün beklediği alanlara ayırır. */
export function parcala(adres: string) {
  const url = coz(adres);
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: veritabaniAdi(adres),
  };
}

export function veritabaniAdi(adres: string): string {
  return decodeURIComponent(coz(adres).pathname.slice(1));
}

/** Neon'un havuzlu (-pooler) adresinin doğrudan karşılığı. Migration bununla çalışır. */
export function dogrudanAdres(adres: string): string {
  const url = coz(adres);
  url.hostname = url.hostname.replace("-pooler.", ".");
  return url.toString();
}

export function ayniVeritabani(a: string, b: string): boolean {
  return (
    coz(dogrudanAdres(a)).hostname === coz(dogrudanAdres(b)).hostname &&
    veritabaniAdi(a) === veritabaniAdi(b)
  );
}

/** Testlerin kullanabileceği tek adresi verir, uygun değilse hata fırlatır. */
export function testAdresi(ortam: Ortam): string {
  const adres = ortam.TEST_DATABASE_URL;
  if (!adres) {
    throw new Error("Testler başlamadı: TEST_DATABASE_URL tanımlı değil.");
  }
  if (!veritabaniAdi(adres).endsWith("_test")) {
    throw new Error("Testler başlamadı: TEST_DATABASE_URL veritabanının adı _test ile bitmiyor.");
  }
  if (ortam.DATABASE_URL && ayniVeritabani(adres, ortam.DATABASE_URL)) {
    throw new Error("Testler başlamadı: TEST_DATABASE_URL geliştirme veritabanıyla aynı.");
  }
  return adres;
}

/** Hata zincirini, adresin parçalarını gizleyerek tek satıra çevirir. */
export function guvenliHata(hata: unknown, adres: string): string {
  const mesajlar: string[] = [];
  for (let h = hata; h instanceof Error; h = h.cause) mesajlar.push(h.message);
  let metin = mesajlar.join(" / ") || "Bilinmeyen bağlantı hatası";
  if (URL.canParse(adres)) {
    const { hostname, password } = new URL(adres);
    const gizli = [adres, hostname, dogrudanAdres(adres), new URL(dogrudanAdres(adres)).hostname];
    gizli.push(password, decodeURIComponent(password));
    for (const parca of gizli) if (parca) metin = metin.replaceAll(parca, "***");
  } else {
    metin = "Bağlantı adresi okunamadı.";
  }
  return metin;
}
