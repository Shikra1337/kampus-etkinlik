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
- Vercel önizlemelerinde giriş kapalıdır. Yalnızca `test` adresinde açıktır.

## Telefonda deneme: `test` adresi

Kamera yalnızca `https` adreste açılır, bu yüzden telefonda `test` branch'inin sabit adresi kullanılır:
<https://kampus-etkinlik-git-test-yce3.vercel.app>

- Geliştirme veritabanını kullanır. Denediklerin yayını etkilemez.
- Vercel ilk açılışta giriş ister, Vercel hesabınla bir kez girersin. Başkaları açamaz.
- `test` branch'i `main`'e merge edilmez, üzerinde çalışılmaz.

**Yeni bir adımı göndermek** (örnekte `adim-5.1`, commit'ler atılmış olmalı):

1. Adımda yeni migration varsa önce geliştirme veritabanında çalıştır, önizleme derlemesi çalıştırmaz:

   ```powershell
   npm.cmd run db:migrate
   ```

2. Branch'i `test`e gönder:

   ```powershell
   git push origin adim-5.1:test
   ```

3. "rejected (non-fast-forward)" yazarsa `test`te bu branch'te olmayan eski bir deneme vardır. Üzerine yaz:

   ```powershell
   git fetch origin
   ```

   ```powershell
   git push --force-with-lease origin adim-5.1:test
   ```

4. Vercel'de **Deployments** sayfasında `test` satırı **Ready** olunca adresi telefonda yenile.

**Ayarları** (Vercel, Settings, Environment Variables): dört giriş ayarı Preview ortamında, yalnızca `test` branch'i için tanımlıdır.
`BETTER_AUTH_URL` yukarıdaki adrestir, `BETTER_AUTH_SECRET` yalnızca buraya aittir, Google kimliği ve gizli anahtarı geliştirme istemcisinindir.
Yayının değerleri buraya yazılmaz. Ayar eksikse ya da başka bir önizlemede de varsa derleme durur.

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
