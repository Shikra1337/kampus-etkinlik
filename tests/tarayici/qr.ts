// QR'ı ekrandan okuyan ve sahte kameraya gösteren yardımcılar.
import type { Locator, Page } from "@playwright/test";
import jsQR from "jsqr";

/**
 * Ekran görüntüsünün noktaları (RGBA). `cerceve` verilirse görüntü o boyda gri bir karenin ortasına konur.
 * Noktaları boş bir sayfada tarayıcı çıkarır.
 */
export async function ekraninNoktalari(page: Page, hedef: Page | Locator, cerceve?: { en: number; boy: number; kenar: number }) {
  const goruntu = (await hedef.screenshot()).toString("base64");
  const bos = await page.context().newPage();
  const { noktalar, en, boy } = await bos.evaluate(
    async ({ veri, cerceve }) => {
      const resim = new Image();
      resim.src = `data:image/png;base64,${veri}`;
      await resim.decode();
      const { en, boy } = cerceve ?? { en: resim.width, boy: resim.height };
      const tuval = new OffscreenCanvas(en, boy).getContext("2d")!;
      if (cerceve) {
        const { kenar } = cerceve;
        tuval.fillStyle = "#777777";
        tuval.fillRect(0, 0, en, boy);
        tuval.drawImage(resim, (en - kenar) / 2, (boy - kenar) / 2, kenar, kenar);
      } else tuval.drawImage(resim, 0, 0);
      const { data } = tuval.getImageData(0, 0, en, boy);
      let yazi = "";
      for (let i = 0; i < data.length; i += 8192) yazi += String.fromCharCode(...data.subarray(i, i + 8192));
      return { noktalar: btoa(yazi), en, boy };
    },
    { veri: goruntu, cerceve },
  );
  await bos.close();
  return { noktalar: new Uint8ClampedArray(Buffer.from(noktalar, "base64")), en, boy };
}

/** Ekranın görüntüsünü alıp QR'ı bir telefon gibi okur. */
export async function qrOku(page: Page, hedef: Page | Locator) {
  const { noktalar, en, boy } = await ekraninNoktalari(page, hedef);
  return jsQR(noktalar, en, boy);
}
