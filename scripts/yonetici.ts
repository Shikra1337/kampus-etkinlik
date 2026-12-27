// Birini yönetici yapar ya da yöneticiliğini geri alır. Bağlantıyı ve e-postayı kendisi sorar:
// komut satırına yazılsalardı terminalin geçmişinde kalırlardı.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { yoneticiKomutu } from "../giris/yonetici-komutu.ts";

if (process.argv.length > 2) {
  console.error("Komutun yanına bir şey yazma, komut geçmişinde kalır. Yalnızca npm run yonetici yaz, gerekeni kendisi sorar.");
  process.exit(1);
}

// Gerçek bir terminal değilse yazılanı terminalin kendisi gösterir, aşağıdaki gizleme işe yaramaz.
if (!process.stdin.isTTY) {
  console.error(
    "Durdu: bu terminal yazdıklarını gizleyemiyor, bağlantı şifresiyle birlikte ekranda görünürdü. Komutu PowerShell'de çalıştır.",
  );
  process.exit(1);
}

// Klavyeden gelen, yalnızca açık bir soru sorulurken ekrana yazılır.
let gorunur = false;
const ekran = new Writable({
  write(parca, _kodlama, bitti) {
    if (gorunur) process.stdout.write(parca);
    bitti();
  },
});
const okuyucu = createInterface({ input: process.stdin, output: ekran, terminal: true, historySize: 0 });
// Ctrl+C ya da girdinin bitmesi.
const iptal = () => {
  console.log("\nKomut durduruldu.");
  process.exit(1);
};
okuyucu.on("close", iptal);

try {
  await yoneticiKomutu({
    async sor(soru) {
      gorunur = true;
      try {
        return await okuyucu.question(soru);
      } finally {
        gorunur = false;
      }
    },
    async gizliSor(soru) {
      process.stdout.write(soru);
      const yanit = await okuyucu.question("");
      process.stdout.write("\n");
      return yanit;
    },
    yaz: (metin) => console.log(metin),
  });
} catch (hata) {
  console.error((hata as Error).message);
  process.exitCode = 1;
} finally {
  okuyucu.off("close", iptal);
  okuyucu.close();
}
