// Giriş ayarları gizlidir: buradaki hiçbir mesaj değerin kendisini yazmaz.

type Ortam = Record<string, string | undefined>;

export const GIRIS_ADLARI = [
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
] as const;

type Ad = (typeof GIRIS_ADLARI)[number];

const BICIM: Record<Ad, [RegExp, string]> = {
  BETTER_AUTH_URL: [/^https?:\/\/[^/\s?#]+$/, "http(s):// ile başlamalı, sonunda / olmamalı"],
  BETTER_AUTH_SECRET: [/^\S{32,}$/, "en az 32 karakter olmalı, boşluk içermemeli"],
  GOOGLE_CLIENT_ID: [
    /^[\w-]+\.apps\.googleusercontent\.com$/,
    ".apps.googleusercontent.com ile bitmeli",
  ],
  GOOGLE_CLIENT_SECRET: [/^GOCSPX-\S+$/, "GOCSPX- ile başlamalı"],
};

/** Eksik ya da biçimi bozuk ayarları, değerlerini yazmadan sayar. */
export function girisSorunlari(ortam: Ortam): string[] {
  return GIRIS_ADLARI.flatMap((ad) => {
    const deger = ortam[ad];
    if (!deger) return [`${ad}: tanımlı değil`];
    const [kalip, aciklama] = BICIM[ad];
    return kalip.test(deger) ? [] : [`${ad}: ${aciklama}`];
  });
}

/** Gizlilik sayfasındaki iletişim adresi. Tanımlı değilse ya da biçimi bozuksa null döner. */
export function iletisimEpostasi(ortam: Ortam): string | null {
  const deger = ortam.CONTACT_EMAIL ?? "";
  return /^[^\s@<>?&]+@[^\s@<>?&]+\.[^\s@<>?&]+$/.test(deger) ? deger : null;
}

export const ILETISIM_SORUNU = "CONTACT_EMAIL: tanımlı değil ya da e-posta biçiminde değil";

export type GirisAyari = {
  adres: string;
  anahtar: string;
  googleId: string;
  googleGizli: string;
};

/** Ayarlar tam değilse null döner: o adreste giriş kapalıdır (örneğin `test` dışındaki Vercel önizlemeleri). */
export function girisAyari(ortam: Ortam): GirisAyari | null {
  if (girisSorunlari(ortam).length > 0) return null;
  return {
    adres: ortam.BETTER_AUTH_URL!,
    anahtar: ortam.BETTER_AUTH_SECRET!,
    googleId: ortam.GOOGLE_CLIENT_ID!,
    googleGizli: ortam.GOOGLE_CLIENT_SECRET!,
  };
}

/**
 * Kimlik ile gizli anahtarın birbirine ait olduğunu Google'a sorar. Uydurma bir kod gönderilir:
 * Google önce istemciyi doğrular, bu yüzden "invalid_client" yalnızca yanlış kimlik ya da anahtar demektir.
 */
export async function googleIstemcisiDogruMu(ayar: GirisAyari): Promise<boolean> {
  const yanit = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: "kontrol",
      client_id: ayar.googleId,
      client_secret: ayar.googleGizli,
      redirect_uri: `${ayar.adres}/api/auth/callback/google`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const { error } = (await yanit.json()) as { error?: string };
  return error !== "invalid_client" && error !== "unauthorized_client";
}

/** Telefonda deneme adresi. Vercel'in önizlemelerinden yalnızca bunda giriş açıktır. */
const testAdresiMi = (ortam: Ortam) => ortam.VERCEL_ENV === "preview" && ortam.VERCEL_GIT_COMMIT_REF === "test";

/**
 * Vercel derlemesinden önce çalışır. Yayında giriş ayarları ve iletişim adresi, `test` branch'inde giriş ayarları
 * doğru olmalıdır. Diğer önizlemelerde giriş ayarı bulunmamalıdır.
 * Hata derlemeyi durdurur, eski site yayında kalır.
 */
export async function girisDerlemeDenetimi(
  ortam: Ortam,
  dogruMu = googleIstemcisiDogruMu,
): Promise<string> {
  const test = testAdresiMi(ortam);
  if (ortam.VERCEL_ENV !== "production" && !test) {
    const fazla = GIRIS_ADLARI.filter((ad) => ortam[ad]);
    if (fazla.length > 0) {
      throw new Error(`Giriş ayarları yalnızca Production'da ve Preview'un test branch'inde durmalı. Fazla olan: ${fazla.join(", ")}`);
    }
    return "Önizleme derlemesi: giriş kapalı.";
  }
  const sorunlar = girisSorunlari(ortam);
  if (test) {
    // Yayının ayarları buraya kopyalandıysa adres tutmaz. Branch'in adresi gizli değildir, mesajda yazabilir.
    const adres = `https://${ortam.VERCEL_BRANCH_URL}`;
    if (ortam.BETTER_AUTH_URL !== adres) sorunlar.push(`BETTER_AUTH_URL: test branch'inde ${adres} olmalı`);
  } else {
    if (ortam.BETTER_AUTH_URL && !ortam.BETTER_AUTH_URL.startsWith("https://")) {
      sorunlar.push("BETTER_AUTH_URL: yayında https:// ile başlamalı");
    }
    if (!iletisimEpostasi(ortam)) sorunlar.push(ILETISIM_SORUNU);
  }
  if (sorunlar.length > 0) throw new Error(`Giriş ayarları hatalı:\n${sorunlar.join("\n")}`);
  if (!(await dogruMu(girisAyari(ortam)!))) {
    throw new Error("Google, GOOGLE_CLIENT_ID ile GOOGLE_CLIENT_SECRET çiftini kabul etmedi.");
  }
  return `${test ? "test adresinin" : "Production"} derlemesi: giriş ayarları doğru.`;
}
