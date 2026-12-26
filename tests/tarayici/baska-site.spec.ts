import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dogrudanAdres } from "../../db/adres.ts";
import { havuzAc } from "../../db/havuz.ts";
import { migrationCalistir } from "../../db/migration.ts";
import { siteOrtami, testAyari, testGirisi } from "../test-girisi.ts";

const BASKA_SITE = "http://localhost:3101";
const ad = `gecici_${randomBytes(6).toString("hex")}_test`;
let site: ChildProcess | undefined;

async function anaVeritabaninda(sorgu: string) {
  const ana = havuzAc(dogrudanAdres(process.env.TEST_DATABASE_URL!), { max: 1 });
  try {
    await ana.query(sorgu);
  } finally {
    await ana.end();
  }
}

// Yayındaki gibi: aynı kod, ama anahtarı ve veritabanı farklı ikinci bir site.
test.beforeAll(async () => {
  test.setTimeout(90_000);
  await anaVeritabaninda(`create database ${ad}`);
  const adres = new URL(process.env.TEST_DATABASE_URL!);
  adres.pathname = `/${ad}`;
  await migrationCalistir(adres.toString());

  site = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3101"], {
    env: { ...process.env, ...siteOrtami(testAyari(undefined, BASKA_SITE), adres.toString()) },
    stdio: "ignore",
  });
  await expect(async () => {
    expect((await fetch(`${BASKA_SITE}/gizlilik`)).ok).toBe(true);
  }).toPass({ timeout: 30_000 });
});

test.afterAll(async () => {
  if (site && site.exitCode === null) {
    site.kill();
    await once(site, "exit");
  }
  await anaVeritabaninda(`drop database if exists ${ad} with (force)`);
});

test("test oturumu, başka anahtar ve veritabanıyla çalışan sitede reddedilir", async ({ page, context }) => {
  const t = await testGirisi(testAyari(process.env.TEST_GIRIS_ANAHTARI));
  try {
    const kisi = await t.oturumAc();
    await context.addCookies(kisi.cerezler);

    // Çerez kendi sitesinde geçerlidir, yani reddin nedeni bozuk bir çerez değildir.
    await page.goto("/profil");
    await expect(page.getByText(kisi.eposta)).toBeVisible();

    // Tarayıcı localhost çerezini port ayırmadan ikinci siteye de gönderir.
    const yanit = await page.goto(`${BASKA_SITE}/profil`);
    expect((await yanit!.request().allHeaders()).cookie).toContain(kisi.cerezler[0].value);
    await expect(page).toHaveURL(`${BASKA_SITE}/giris?donus=%2Fprofil`);
  } finally {
    await t.kapat();
  }
});
