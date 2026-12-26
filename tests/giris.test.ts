import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { ESLint } from "eslint";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { account, user } from "../db/schema.ts";
import { adOnayiYolu } from "../giris/donus.ts";
import { testAyari, testGirisi } from "./test-girisi.ts";

const ayar = testAyari();
let t: Awaited<ReturnType<typeof testGirisi>>;

beforeAll(async () => {
  t = await testGirisi(ayar);
});
afterAll(() => t.kapat());
afterEach(() => vi.unstubAllGlobals());

test("yardımcı, test veritabanı dışında çalışmaz", async () => {
  for (const ad of ["kampus_dev", "kampus_prod"]) {
    const TEST_DATABASE_URL = `postgresql://u:p@ep-a.eu-central-1.aws.neon.tech/${ad}`;
    await expect(testGirisi(ayar, { TEST_DATABASE_URL })).rejects.toThrow("_test ile bitmiyor");
  }
  await expect(testGirisi(ayar, {})).rejects.toThrow("tanımlı değil");
});

test("tests/ dışındaki kod test yardımcısını içe aktaramaz", async () => {
  const eslint = new ESLint();
  const hatalar = async (kod: string, filePath: string) =>
    (await eslint.lintText(kod, { filePath }))[0].messages.filter((m) =>
      m.ruleId?.startsWith("no-restricted"),
    ).length;

  for (const kod of [
    'import "../tests/test-girisi.ts";',
    'import "@/tests/test-girisi";',
    'export * from "../../tests/test-girisi.ts";',
    'await import("../tests/test-girisi.ts");',
    'import { testUtils } from "better-auth/plugins"; testUtils();',
  ]) {
    expect(await hatalar(kod, "app/deneme.ts"), kod).toBeGreaterThan(0);
  }
  expect(await hatalar('import "./test-girisi.ts";', "tests/deneme.ts")).toBe(0);
});

test("başka anahtarla çalışan site, aynı veritabanında bile test oturumunu reddeder", async () => {
  const baskaSite = await testGirisi(testAyari());
  try {
    const { basliklar, id } = await t.oturumAc();
    expect((await t.giris.api.getSession({ headers: basliklar }))?.user.id).toBe(id);
    expect(await baskaSite.giris.api.getSession({ headers: basliklar })).toBeNull();
  } finally {
    await baskaSite.kapat();
  }
});

test("e-posta ve şifreyle giriş ve kayıt kapalıdır, tek sağlayıcı Google'dır", async () => {
  const body = { email: `${randomUUID()}@test.invalid`, password: "uzun-bir-sifre", name: "A" };
  await expect(t.giris.api.signUpEmail({ body })).rejects.toThrow();
  await expect(t.giris.api.signInEmail({ body })).rejects.toThrow();
  expect((await t.giris.$context).socialProviders.map((s) => s.id)).toEqual(["google"]);
});

test("Google girişi: hesap açılır, anahtarlar saklanmaz, site içi adrese dönülür", async () => {
  const eposta = `${randomUUID()}@test.invalid`;
  const parca = (veri: object) => Buffer.from(JSON.stringify(veri)).toString("base64url");
  const donusAdresi = adOnayiYolu("/etkinlik/12?sekme=bilet&q=ş");
  const simdi = Math.floor(Date.now() / 1000);

  const gir = async () => {
    const { headers, response } = await t.giris.api.signInSocial({
      body: { provider: "google", callbackURL: donusAdresi },
      returnHeaders: true,
    });
    const google = new URL(response.url!);
    expect(google.origin).toBe("https://accounts.google.com");
    expect(google.searchParams.get("scope")!.split(" ").sort()).toEqual(["email", "openid", "profile"]);

    // Google'ın sunucusu yerine geçer. Kimlik bilgisi Google'dan geldiği gibi id_token içindedir.
    vi.stubGlobal("fetch", async () =>
      Response.json({
        access_token: "google-anahtari",
        refresh_token: "google-anahtari",
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid email profile",
        id_token: [
          parca({ alg: "RS256", typ: "JWT" }),
          parca({
            iss: "https://accounts.google.com",
            aud: ayar.googleId,
            sub: eposta,
            email: eposta,
            email_verified: true,
            name: "Ayşe Yılmaz",
            picture: "https://lh3.googleusercontent.com/a/foto",
            iat: simdi,
            exp: simdi + 3600,
          }),
          "imza",
        ].join("."),
      }),
    );
    const donus = new URL(`${ayar.adres}/api/auth/callback/google`);
    donus.searchParams.set("code", "kod");
    donus.searchParams.set("state", google.searchParams.get("state")!);
    const cerez = headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return t.giris.handler(new Request(donus, { headers: { cookie: cerez } }));
  };

  try {
    const yanit = await gir();
    expect(yanit.status).toBe(302);
    expect(yanit.headers.get("location")).toBe(donusAdresi);
    expect(yanit.headers.getSetCookie().join()).toContain("session_token");

    const [kisi] = await t.db.select().from(user).where(eq(user.email, eposta));
    expect(kisi).toMatchObject({ name: "Ayşe Yılmaz", image: expect.stringContaining("foto") });
    expect(kisi.confirmedName).toBeNull(); // Google'daki ad kendiliğinden onaylanmış sayılmaz.
    await t.db.update(user).set({ confirmedName: "Ayşe Gül" }).where(eq(user.id, kisi.id));

    // İkinci giriş yeni hesap açmaz, onaylanan adı değiştirmez, son giriş zamanını günceller, yine anahtar saklamaz.
    await gir();
    const kisiler = await t.db.select().from(user).where(eq(user.email, eposta));
    expect(kisiler).toHaveLength(1);
    expect(kisiler[0].confirmedName).toBe("Ayşe Gül");
    expect(kisiler[0].lastLoginAt.getTime()).toBeGreaterThan(kisi.lastLoginAt.getTime());
    const hesaplar = await t.db.select().from(account).where(eq(account.userId, kisi.id));
    expect(hesaplar).toHaveLength(1);
    expect(JSON.stringify(hesaplar)).not.toContain("google-anahtari");
    expect(hesaplar[0]).toMatchObject({ accessToken: null, refreshToken: null, idToken: null });
  } finally {
    await t.db.delete(user).where(eq(user.email, eposta));
  }
});
