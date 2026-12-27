import type { APIRequestContext, Page, Request } from "@playwright/test";

/** Yetkili kişinin tarayıcısından çıkan işlem isteğini yakalar ve sunucuya ulaşmadan durdurur. */
export async function istegiYakala(page: Page, yap: () => Promise<void>): Promise<Request> {
  const islemMi = (istek: Request) => istek.method() === "POST" && "next-action" in istek.headers();
  await page.route("**/*", (yol) => (islemMi(yol.request()) ? yol.abort() : yol.fallback()));
  const [istek] = await Promise.all([page.waitForRequest(islemMi), yap()]);
  await page.unrouteAll();
  return istek;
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
