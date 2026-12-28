@AGENTS.md

# Kampüs Etkinlik

Başlamadan önce `SPEC.md`'de ilgili adımı oku. Yalnızca o adımı yap, sonrakine geçme.

## Komutlar

- `npm run dev`: siteyi bilgisayarda açar
- `npm test`: testleri bir kez çalıştırır
- `npm run test:tarayici`: siteyi derler, test veritabanıyla açar, tarayıcı testlerini çalıştırır
- `npm run typecheck`: TypeScript kontrolü (Stop hook'u da bunu çalıştırır)
- `npm run lint`: kod kontrolü
- `npm run build`: yayın derlemesi
- `npm run db:generate`: `db/schema.ts` değişince migration dosyası üretir
- `npm run db:migrate`: migration'ı geliştirme veritabanında çalıştırır
- `npm run db:kontrol`: veritabanı adreslerini değerlerini göstermeden kontrol eder
- `npm run yonetici`: birini yönetici yapar ya da yöneticiliğini geri alır, bağlantıyı ve e-postayı kendisi sorar. Yayında yalnızca proje sahibi çalıştırır
- `npm run giris:kontrol`: Google giriş ayarlarını ve `CONTACT_EMAIL`'i değerlerini göstermeden kontrol eder

## Çalışma kuralları

- Her adım güncel `main`'den açılan yeni bir branch'te yapılır ve PR ile biter. Merge'i proje sahibi yapar.
- Her adım, önceki adımın `SPEC.md`'deki kutularını işaretler.
- Sitede görünen bir şey yaparken önce `SPEC.md`'deki "Tasarım" bölümünü oku ve `docs/tasarim/afis-ekranlar.png` görseline bak, yeni sayfa ona benzesin.
- Bana verdiğin terminal komutlarında `npm` yerine `npm.cmd` yaz, PowerShell'im `npm`'i engelliyor.
- `package.json`'a yeni komut eklenince yukarıdaki listeye de bir satır yazılır.
- Şifre ve anahtar isteme, `.env.local` dosyasını okuma. Commit'ten önce git dışında olduğunu kontrol et: `git check-ignore .env.local`.
- Tarayıcı testlerini GitHub'daki ayarla çalıştır: önce `npm run build`, sonra `CI=1` ile `npm run test:tarayici` (işçi sayısı `playwright.config.ts` içindedir). GitHub testi yeşil olmadan "bitti" deme.
- Bitirirken `SPEC.md`'deki her maddeyi kanıtıyla göster ve yapılanı basitçe anlat.
