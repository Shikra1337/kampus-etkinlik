// .env.local'deki giriş ayarlarını ve iletişim adresini değerlerini yazmadan kontrol eder.
import {
  girisAyari,
  girisSorunlari,
  googleIstemcisiDogruMu,
  iletisimEpostasi,
  ILETISIM_SORUNU,
} from "../giris/ayar.ts";

const sorunlar = girisSorunlari(process.env);
if (process.env.BETTER_AUTH_URL && process.env.BETTER_AUTH_URL !== "http://localhost:3000") {
  sorunlar.push("BETTER_AUTH_URL: bilgisayarda http://localhost:3000 olmalı");
}
if (!iletisimEpostasi(process.env)) sorunlar.push(ILETISIM_SORUNU);

if (sorunlar.length > 0) {
  for (const sorun of sorunlar) console.log(`HATA   ${sorun}`);
  process.exitCode = 1;
} else {
  console.log("TAMAM  Beş ayar da tanımlı ve biçimi doğru");
  const dogru = await googleIstemcisiDogruMu(girisAyari(process.env)!).catch(() => null);
  if (dogru) console.log("TAMAM  Google, kimlik ve gizli anahtarı kabul etti");
  else if (dogru === null) console.log("HATA   Google'a ulaşılamadı, yeniden dene");
  else console.log("HATA   Google bu kimlik ve gizli anahtar çiftini kabul etmedi");
  if (!dogru) process.exitCode = 1;
}
