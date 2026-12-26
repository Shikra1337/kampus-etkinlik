import { connection } from "next/server";
import { getGiris } from "../../../../../giris/index.ts";

// Better Auth'un dışarı açılan tek adresi. Bütün adreslerini açmıyoruz: giriş ve çıkış
// app/giris/eylemler.ts'den yapılır, e-posta/şifre ve profil değiştirme adresleri hiç yoktur.
export async function GET(istek: Request) {
  await connection(); // Yoksa ayarsız yapılan derlemenin 404 yanıtı sabitlenir.
  return (await getGiris()?.handler(istek)) ?? new Response(null, { status: 404 });
}
