# Kampüs Etkinlik Platformu

Kulüpler etkinlik açar, öğrenciler kontenjana kaydolup QR bilet alır, bilet kapıda okutulur.

Yapım aşamasında. Kurallar ve adımlar: [SPEC.md](SPEC.md)

## Bilgisayarda çalıştırma

```bash
npm install
npm run dev
```

Sonra <http://localhost:3000> adresini aç.

## Google ile giriş ve iletişim adresi

`.env.local` dosyasında beş ayar daha durur. Yayının ayarları farklıdır ve yalnızca Vercel'in Production ortamındadır.

| Ad | Bilgisayardaki değer |
|---|---|
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | Rastgele, en az 32 karakter |
| `GOOGLE_CLIENT_ID` | Geliştirme istemcisinin kimliği |
| `GOOGLE_CLIENT_SECRET` | Geliştirme istemcisinin gizli anahtarı |
| `CONTACT_EMAIL` | Gizlilik sayfasında görünen e-posta. Koda, dokümanlara ve commit'lere yazılmaz |

- `npm run giris:kontrol`: ayarları değerlerini göstermeden kontrol eder
- Vercel önizlemelerinde giriş kapalıdır.

## Testler

- `npm test`: kurallar
- `npm run test:tarayici`: tarayıcı testleri. İlk seferden önce `npx playwright install chromium` gerekir.

İkisi de yalnızca adı `_test` ile biten veritabanıyla çalışır.

## Veritabanı

Adresler `.env.local` dosyasında durur: `DATABASE_URL` (adı `_dev` ile biter) ve `TEST_DATABASE_URL` (adı `_test` ile biter).

- `npm run db:kontrol`: adresleri değerlerini göstermeden kontrol eder
- `npm run db:generate`: `db/schema.ts` değişince migration dosyası üretir
- `npm run db:migrate`: migration'ı geliştirme veritabanında çalıştırır

## Yönetici

`npm run yonetici`: birini yönetici yapar, zaten yöneticiyse yöneticiliğini geri alır.

- Veritabanı bağlantısını (ekranda görünmez) ve e-postayı kendisi sorar. Komutun yanına bir şey yazılmaz.
- Geliştirme mi yayın mı olduğunu yazar, `evet` yazılmadan bir şey değiştirmez.
- Kişi o siteye önce bir kez giriş yapmış olmalıdır.

## Yayın

Yayın migration'ı elle çalıştırılmaz, Vercel'in Production derlemesinde çalışır.
