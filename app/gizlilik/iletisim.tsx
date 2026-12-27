import { connection } from "next/server";
import { iletisimEpostasi } from "../../giris/ayar.ts";

/** Adres kodda durmaz, sayfa istendiğinde CONTACT_EMAIL ayarından okunur. */
export async function Iletisim() {
  await connection(); // Yoksa derleme sırasındaki değer sayfaya sabitlenir.
  const eposta = iletisimEpostasi(process.env);
  if (!eposta) return <p>İletişim e-postası bu adreste ayarlı değil.</p>;
  return (
    <p>
      Hesabının silinmesini istemek, uygunsuz bir içeriği bildirmek ya da soru sormak için{" "}
      <a href={`mailto:${eposta}`} className="py-3 wrap-anywhere underline underline-offset-4">
        {eposta}
      </a>{" "}
      adresine yaz.
    </p>
  );
}
