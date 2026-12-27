/**
 * Elle yazılan e-postayı Better Auth'un sakladığı biçime çevirir: boşluksuz ve küçük harfli.
 * E-posta biçiminde değilse null döner.
 */
export function epostaDuzelt(deger: unknown): string | null {
  if (typeof deger !== "string") return null;
  const eposta = deger
    .replace(/[\s\p{Cc}\p{Cf}]/gu, "")
    .replaceAll("İ", "i") // Türkçe klavyede büyük yazılan "i".
    .toLowerCase();
  return /^[^@]+@[^@]+\.[^@]+$/.test(eposta) ? eposta : null;
}
