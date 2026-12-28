import type { APIRequestContext, Page, Request } from "@playwright/test";

/** Tarayıcı, link önizlemesi yapan botlar ve Next'in site içi geçişi. */
export const ISTEMCILER: Record<string, Record<string, string>> = {
  tarayici: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0" },
  whatsapp: { "user-agent": "WhatsApp/2.23.20.0" },
  facebook: { "user-agent": "facebookexternalhit/1.1" },
  twitter: { "user-agent": "Twitterbot/1.0" },
  google: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  "site içi geçiş": { rsc: "1" },
};

export const cerez = (kisi: { cerezler: { name: string; value: string }[] }) => kisi.cerezler.map((c) => `${c.name}=${c.value}`).join("; ");

/**
 * Sayfayı verilen çerezle ister. Next, site içi geçişi önce aynı adresin `_rsc` ekli haline yönlendirir. Playwright
 * yönlendirmeyi kendisi izlerse çerezi düşürür ve girişli kişi yerine ziyaretçi denenmiş olur, bu yüzden burada izlenir.
 */
export async function sayfaIste(request: APIRequestContext, yol: string, basliklar: Record<string, string>, cookie: string) {
  const iste = (adres: string) => request.get(adres, { headers: { ...basliklar, cookie }, maxRedirects: 0 });
  const yanit = await iste(yol);
  const yeni = yanit.headers().location;
  return yeni?.startsWith(`${yol}?_rsc`) ? iste(yeni) : yanit;
}

/** Yetkili kişinin tarayıcısından çıkan işlem isteğini yakalar ve sunucuya ulaşmadan durdurur. */
export async function istegiYakala(page: Page, yap: () => Promise<void>): Promise<Request> {
  const islemMi = (istek: Request) => istek.method() === "POST" && "next-action" in istek.headers();
  await page.route("**/*", (yol) => (islemMi(yol.request()) ? yol.abort() : yol.fallback()));
  const [istek] = await Promise.all([page.waitForRequest(islemMi), yap()]);
  await page.unrouteAll();
  return istek;
}

/**
 * Yanıtın ekranda görünen yazısı ve Next'in sayfayla gönderdiği veri. Next bu veriyi her seferinde
 * başka yerlerden bölebilir, bu yüzden parçalar birleştirilir ve satırlar sıralanır. Adresteki kimlik ve
 * Next'in her isteğe verdiği rastgele numara maskelenir. Kalan her fark gerçek bir farktır.
 */
export function yanitinIcerigi(govde: string, kimlik: string) {
  const metin = govde.replaceAll(kimlik, "KIMLIK").replace(/(\\?")[\w-]{21}([vm]\\?")/g, "$1ISTEK$2");
  const veri = [...metin.matchAll(/self\.__next_f\.push\((\[1,"[\s\S]*?"\])\)<\/script>/g)]
    .map(([, parca]) => JSON.parse(parca)[1])
    .join("");
  const sirala = (yazi: string) => yazi.split("\n").toSorted();
  return { yazi: sirala(metin.replace(/<script[\s\S]*?<\/script>/g, "")), veri: sirala(veri) };
}

/** Yakalanan isteği başka birinin çerezleriyle gönderir. `degistir` gönderilen veriyi elle değiştiren kişidir. */
export async function yenidenGonder(
  request: APIRequestContext,
  istek: Request,
  cerezler: { name: string; value: string }[],
  degistir?: (govde: string) => string,
) {
  const basliklar = await istek.allHeaders();
  const headers: Record<string, string> = {
    origin: new URL(istek.url()).origin,
    cookie: cerezler.map((c) => `${c.name}=${c.value}`).join("; "),
  };
  for (const ad of ["accept", "content-type", "next-action", "next-router-state-tree"]) headers[ad] = basliklar[ad];
  const govde = istek.postDataBuffer()!;
  const data = degistir ? Buffer.from(degistir(govde.toString("utf8")), "utf8") : govde;
  return request.post(istek.url(), { headers, data, maxRedirects: 0 });
}
