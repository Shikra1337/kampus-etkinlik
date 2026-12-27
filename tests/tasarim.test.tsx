import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { Afis, AfisListesi } from "../tasarim/afis.tsx";
import {
  AfisCizimi,
  RENKLER,
  SEKILLER,
  renkMi,
  sekilMi,
  type RenkAnahtari,
} from "../tasarim/afis-sekilleri.tsx";

const renkler = Object.keys(RENKLER) as RenkAnahtari[];

test("25 şekil, düz renk ve 6 renk vardır", () => {
  expect(SEKILLER).toHaveLength(26);
  expect(renkler).toHaveLength(6);
});

describe.each(renkler)("%s", (renk) => {
  test.each(SEKILLER.map((s) => s.anahtar))("%s hatasız çizilir", (sekil) => {
    const hata = vi.spyOn(console, "error"); // React bozuk özellikleri buraya yazar.
    const cizim = renderToStaticMarkup(<AfisCizimi sekil={sekil} renk={renk} />);
    const afis = renderToStaticMarkup(<Afis sekil={sekil} renk={renk} gun={24} baslik="Başlık" />);
    expect(hata).not.toHaveBeenCalled();
    hata.mockRestore();

    expect(afis).toContain(RENKLER[renk].zemin);
    expect(cizim + afis).not.toMatch(/undefined|NaN/);
    if (sekil === "duz") {
      expect(cizim).toBe("");
      expect(afis).toMatch(new RegExp(`<text[^>]*fill="${RENKLER[renk].ton}"[^>]*>24</text>`));
    } else {
      expect(cizim).toMatch(/^<svg aria-hidden="true".*<(path|circle|ellipse) /);
      expect(afis).toContain(cizim.slice(cizim.indexOf(">") + 1));
      expect(afis).not.toContain("24</text>");
    }
  });
});

test("listedeki anahtarlar kabul edilir", () => {
  for (const { anahtar } of SEKILLER) expect(sekilMi(anahtar), anahtar).toBe(true);
  for (const renk of renkler) expect(renkMi(renk), renk).toBe(true);
});

test.each([
  "", " ", "yok", "Mavi", "SATRANC", "satranc ", "mavi,sari", "#2449D8", "red", "url(#a)",
  "<svg onload=alert(1)>", "afis.svg", "__proto__", "constructor", "toString", "hasOwnProperty",
  null, undefined, 0, true, {}, ["satranc"], ["mavi"], { anahtar: "duz" },
])("listede olmayan anahtar reddedilir: %j", (deger) => {
  expect(sekilMi(deger)).toBe(false);
  expect(renkMi(deger)).toBe(false);
});

test("başlıktaki HTML düz yazı olarak kalır", () => {
  const html = renderToStaticMarkup(<Afis sekil="duz" renk="mavi" gun={1} baslik="<img src=x>" />);
  expect(html).toContain("&lt;img src=x&gt;");
});

test("boş liste hata vermez", () => {
  expect(renderToStaticMarkup(<AfisListesi afisler={[]} />)).toMatch(/^<ul[^>]*><\/ul>$/);
});
