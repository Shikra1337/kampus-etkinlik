import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { Etkinlikler } from "../app/etkinlik-listesi.tsx";
import Home from "../app/page";

type Etkinlik = Parameters<typeof Etkinlikler>[0]["buHafta"][number];
const etkinlik = (baslik: string, degisen: Partial<Etkinlik> = {}): Etkinlik => ({
  id: baslik,
  baslik,
  aciklama: "",
  yer: "Amfi",
  baslangic: new Date("2027-03-14T16:00Z"),
  bitis: new Date("2027-03-14T18:00Z"),
  kontenjan: 50,
  kayitli: 38,
  sekil: "konser",
  renk: "mavi",
  durum: "yayinda",
  asama: "yayinda",
  kaydoldu: false,
  surum: 2,
  gorunurluk: "acik",
  kulup: { id: "k", ad: "Müzik Kulübü", sekil: "duz", renk: "mavi" },
  ...degisen,
});
const ciz = (buHafta: string[], dahaSonra: string[]) =>
  renderToStaticMarkup(<Etkinlikler buHafta={buHafta.map((ad) => etkinlik(ad))} dahaSonra={dahaSonra.map((ad) => etkinlik(ad))} />);
/** Afişler sayfadaki sırayla: adı ve büyük olup olmadığı. */
const afisler = (html: string) =>
  html
    .split("<article")
    .slice(1)
    .map((a) => [a.match(/<a [^>]*>([^<]*)<\/a>/)![1], a.includes("min-h-52")]);

test("ana sayfa site adını ve başlığını gösterir", () => {
  const html = renderToStaticMarkup(<Home />);
  expect(html).toContain("Kampüs Etkinlik");
  expect(html).toMatch(/<h1[^>]*>Bu hafta ne var\?<\/h1>/);
});

test("yalnızca en yakın etkinlik büyüktür, sonraki haftalar ayrı durur", () => {
  const html = ciz(["Bir", "İki"], ["Üç", "Dört"]);
  expect(afisler(html)).toEqual([["Bir", true], ["İki", false], ["Üç", false], ["Dört", false]]);
  expect(html.indexOf("Daha sonra")).toBeGreaterThan(html.indexOf("İki"));
  expect(html.indexOf("Daha sonra")).toBeLessThan(html.indexOf("Üç"));
  expect(html).toContain("14 Mart, 19.00");
  expect(html.match(/12 yer kaldı/g)).toHaveLength(4);
});

test("Kaydol yalnızca büyük afişte ve kaydolabilecek kişiye görünür, etkinliğin sayfasına götürür", () => {
  const tek = (degisen: Partial<Etkinlik>) =>
    renderToStaticMarkup(<Etkinlikler buHafta={[etkinlik("Bir", degisen), etkinlik("İki")]} dahaSonra={[]} />);
  const dugmeler = (html: string) => [...html.matchAll(/<a [^>]*aria-label="Kaydol: ([^"]*)"[^>]*>/g)];
  const acik = dugmeler(tek({}));
  expect(acik.map(([, ad]) => ad)).toEqual(["Bir"]);
  expect(acik[0][0]).toContain('href="/etkinlik/Bir"');
  for (const [degisen, yazi] of [
    [{ kayitli: 50 }, "Doldu"],
    [{ asama: "basladi" }, "Başladı"],
    [{ kaydoldu: true }, "12 yer kaldı"],
  ] as const) {
    const html = tek(degisen);
    expect(dugmeler(html)).toEqual([]);
    expect(html).toContain(yazi);
  }
});

test("bu hafta boşsa bunu yazar, ilk etkinlik yine büyüktür", () => {
  const html = ciz([], ["Üç", "Dört"]);
  expect(html).toContain("Bu hafta etkinlik yok.");
  expect(afisler(html)).toEqual([["Üç", true], ["Dört", false]]);
  expect(ciz(["Bir"], [])).not.toContain("Daha sonra");
});

test("hiç etkinlik yoksa yazı ve süs afişleri görünür, sahte etkinlik görünmez", () => {
  const html = ciz([], []);
  expect(html).toContain("Şu an yayında etkinlik yok.");
  expect(html.match(/<svg/g)).toHaveLength(6);
  expect(html).toContain('aria-hidden="true"');
  expect(html).not.toMatch(/<article|<a |<h2/);
});
