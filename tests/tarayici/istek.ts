import type { APIRequestContext, Page, Request } from "@playwright/test";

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

/** Yakalanan isteği başka birinin çerezleriyle gönderir. */
export async function yenidenGonder(request: APIRequestContext, istek: Request, cerezler: { name: string; value: string }[]) {
  const basliklar = await istek.allHeaders();
  const headers: Record<string, string> = {
    origin: new URL(istek.url()).origin,
    cookie: cerezler.map((c) => `${c.name}=${c.value}`).join("; "),
  };
  for (const ad of ["accept", "content-type", "next-action", "next-router-state-tree"]) headers[ad] = basliklar[ad];
  return request.post(istek.url(), { headers, data: istek.postDataBuffer()!, maxRedirects: 0 });
}
