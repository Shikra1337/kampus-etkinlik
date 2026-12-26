import { expect, test } from "vitest";
import { guvenliDonus } from "../giris/donus.ts";

test.each(["/", "/profil", "/etkinlik/12?sekme=bilet#qr", "/ara?q=a%2Fb"])(
  "site içi adres korunur: %s",
  (adres) => expect(guvenliDonus(adres)).toBe(adres),
);

test.each([
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "\\\\evil.example",
  "/\t/evil.example",
  "/.//evil.example",
  "/a/..//evil.example",
  "/%2F/evil.example",
  "/%5cevil.example",
  "javascript:alert(1)",
  "profil",
  "",
  undefined,
  ["/profil", "/giris"],
])("dış ya da bozuk adres ana sayfaya döner: %j", (adres) => {
  expect(guvenliDonus(adres)).toBe("/");
});
