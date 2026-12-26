const SITE = "https://site.invalid";

/** Girişten sonra dönülecek adres. Yalnızca site içi bir yol kabul edilir, gerisi ana sayfaya döner. */
export function guvenliDonus(deger: unknown): string {
  // Ters bölü ve kontrol karakterlerini tarayıcı "/" sayabilir ya da atabilir: "/\evil.com" dış adrestir.
  if (typeof deger !== "string" || !/^\/(?!\/)[^\\\u0000-\u001f\u007f-\u009f]*$/.test(deger)) return "/";
  if (!URL.canParse(deger, SITE)) return "/";
  const url = new URL(deger, SITE);
  // "/./" gibi parçalar çözülünce yol yine "//" ile başlayabilir. Better Auth %2F ve %5C'yi de reddeder.
  if (url.origin !== SITE || url.pathname.startsWith("//") || /%2f|%5c/i.test(url.pathname)) return "/";
  return url.pathname + url.search + url.hash;
}

export function girisYolu(donus: string): string {
  return `/giris?donus=${encodeURIComponent(donus)}`;
}

/** Adı onaylanmış kişi bu adreste beklemeden `donus`a geçer. */
export function adOnayiYolu(donus: string): string {
  return `/ad-onayi?donus=${encodeURIComponent(donus)}`;
}
