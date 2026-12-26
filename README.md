# Kampüs Etkinlik Platformu

Kulüpler etkinlik açar, öğrenciler kontenjana kaydolup QR bilet alır, bilet kapıda okutulur.

Yapım aşamasında. Kurallar ve adımlar: [SPEC.md](SPEC.md)

## Bilgisayarda çalıştırma

```bash
npm install
npm run dev
```

Sonra <http://localhost:3000> adresini aç.

## Veritabanı

Adresler `.env.local` dosyasında durur: `DATABASE_URL` (adı `_dev` ile biter) ve `TEST_DATABASE_URL` (adı `_test` ile biter).

- `npm run db:kontrol`: adresleri değerlerini göstermeden kontrol eder
- `npm run db:generate`: `db/schema.ts` değişince migration dosyası üretir
- `npm run db:migrate`: migration'ı geliştirme veritabanında çalıştırır

Yayın migration'ı elle çalıştırılmaz, Vercel'in Production derlemesinde çalışır.
