@AGENTS.md

# Kampüs Etkinlik

Başlamadan önce `SPEC.md`'de ilgili adımı oku. Yalnızca o adımı yap, sonrakine geçme.

## Komutlar

- `npm run dev`: siteyi bilgisayarda açar
- `npm test`: testleri bir kez çalıştırır
- `npm run typecheck`: TypeScript kontrolü (Stop hook'u da bunu çalıştırır)
- `npm run lint`: kod kontrolü
- `npm run build`: yayın derlemesi

## Çalışma kuralları

- Her adım güncel `main`'den açılan yeni bir branch'te yapılır ve PR ile biter. Merge'i proje sahibi yapar.
- Her adım, önceki adımın `SPEC.md`'deki kutularını işaretler.
- Şifre ve anahtar isteme, `.env.local` dosyasını okuma. Commit'ten önce git dışında olduğunu kontrol et: `git check-ignore .env.local`.
- Bitirirken `SPEC.md`'deki her maddeyi kanıtıyla göster ve yapılanı basitçe anlat.
