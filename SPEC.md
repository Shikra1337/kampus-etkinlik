# Kampüs Etkinlik Platformu

Kulüpler etkinlik açar, öğrenciler kontenjana kaydolup QR bilet alır, bilet kapıda okutulur.

**Hedef:** Arkadaşlarla denenecek, yayında çalışan küçük bir ilk sürüm (MVP).
Arayüz Türkçe, sade ve mobil öncelikli. Saatler Türkiye saatiyle (`Europe/Istanbul`) gösterilir.

Kararların nedenleri: [docs/kararlar.md](docs/kararlar.md)

**İçindekiler:** [Araçlar](#araçlar) · [Çalışma şekli](#çalışma-şekli) · [Kurallar](#kurallar) · [Tasarım](#tasarım) · [Tablolar](#tablolar) · [Güvenlik](#güvenlik) · [Adımlar](#adımlar) · [Sonra](#sonra)

---

## Araçlar

| İhtiyaç | Araç |
|---|---|
| Uygulama | Next.js, TypeScript |
| Yayın | Vercel, ücretsiz plan, Frankfurt bölgesi |
| Veritabanı | PostgreSQL (Neon, ücretsiz plan, Frankfurt); geliştirme, test ve yayın için üç ayrı veritabanı |
| Veritabanına erişim | Drizzle, etkileşimli transaction destekleyen WebSocket bağlantısıyla (`neon-ws`) |
| Giriş | Better Auth |
| Görünüm | Tailwind, `next/font` (Unbounded ve Onest), 2.1'den itibaren shadcn/ui |
| Test | Vitest (kurallar), Playwright (tarayıcıda ana akış) |

## Çalışma şekli

1. Her adım ayrı oturum ve ayrı branch'tir. Oturum, bu dosyadaki ilgili adımı okuyarak başlar.
2. Merge, GitHub'da PR ile yapılır. İki şartı vardır: testler PR'da yeşildir, proje sahibi deneyip onaylamıştır. 1.1'de GitHub Actions henüz olmadığı için derlemenin geçmesi yeterlidir.
   - Deneme merge'den önce bilgisayarda, 4.2'den sonra gerekirse `test` adresinde yapılır. Listelerde "yayında" yazan maddeler merge'den sonra denenir.
3. Kod yazarken yalnızca proje sahibinin vermesi gereken bir karar varsa durulur.
4. Sitede görünen her adımın sonunda Claude siteyi bilgisayarda çalıştırır (`npm run build`, sonra `npm run start`), değişen sayfayı tarayıcıda dener ve kanıt (ekran görüntüsü veya çıktı) gösterir.
   - `/verify` bunun yerine geçmez: Claude onu çağıramaz, yalnızca proje sahibi yazınca çalışır. İsteyen ek kontrol için yazabilir.
5. Adım sonunda yapılan iş kısa ve basit anlatılır, bakılacak en önemli 2-3 dosya nedeniyle gösterilir.
6. **2.1, 3.1, 4.1 ve 5.1** başlarken "`/effort high` yaz" diye hatırlatılır. Bitince merge'den önce commit atılır ve "yeni oturumda `/code-review` çalıştır" diye hatırlatılır.
7. Şifre ve anahtarlar sohbette istenmez. Proje sahibi bunları `.env.local` dosyasına ve Vercel ayarlarına kendisi girer. Her commit'ten önce `.env.local` dosyasının git dışında olduğu kontrol edilir.
8. `test` branch'i 4.2'de kurulur. Yalnızca telefonda deneme içindir, geliştirme veritabanını kullanır ve `main`'e merge edilmez.
9. Her adım, önceki adımın kutularını işaretler. "Sen" ve "yayında" maddeleri ancak merge sırasında ya da sonrasında tamamlandığı için adım kendi kutularını işaretlemez.

---

## Kurallar

### Hesap ve yetki

- Giriş Google ile yapılır. Düğmenin altında yalnızca ad, e-posta ve profil fotoğrafının alındığı yazar.
- İlk girişte kişi adını soyadını onaylar ya da düzeltir. Yanında "Kapıda kimliğinle karşılaştırılabilir" yazar.
- Ad profilden değişebilir. Bilet kayıt anındaki adı saklar, değişiklik mevcut biletleri etkilemez. Profil sayfası bunu yazar.
- "Kaydol"a basıp giriş yapan kişi, ad onayından sonra bile aynı etkinliğe döner. Otomatik kaydolmaz. Dönüş adresi yalnızca kendi sitemiz olabilir.
- Herkes öğrenci olarak başlar. Kulüp yetkisi yalnızca o kulüpte geçerlidir, bir kulübün birden fazla yetkilisi olabilir.
- Yöneticilik yalnızca bilgisayardaki bir komutla verilir ve aynı komutla geri alınır (2.1). E-posta koda yazılmaz, siteden kimse yönetici olamaz.
- Yönetici sayfası: kulüp ekle, kulübün adını ve afişini düzelt, e-postayla yetkili ata, yetkiyi kaldır. Atanacak kişi önce bir kez giriş yapmış olmalıdır, yapmadıysa sayfa bunu açıkça yazar.
- Yönetici sayfasında bütün kulüplerin yayınlanmış etkinlikleri de listelenir. Yönetici bilgilerini salt okunur görür ve oradan kaldırır (2.4).
- Yönetici olmayan kişi (ziyaretçi dahil) yönetici sayfalarında "bulunamadı" görür. Yönetici sayfasının linkini yalnızca yönetici görür.
- Yetkili, kulüplerine ana sayfada yalnızca kendisinin gördüğü "Kulüplerim" linkinden ulaşır. Birden fazla kulübü olabilir.
- Aynı adla ikinci kulüp olamaz. Büyük küçük harf, fazla boşluk ve `ı`/`i` farkı sayılmaz.
- Bütün yetki kontrolleri her istekte sunucuda, yalnızca sayfada değil **her işlemin içinde de** yapılır. Kaldırılan yetki hemen geçersiz olur.

### Kim neyi görür

| Kişi | Görebildiği |
|---|---|
| Ziyaretçi | Yayındaki herkese açık etkinlikler, linkini bildiği gerçek etkinlikler, kalan yer sayısı |
| Öğrenci | Ziyaretçinin gördükleri ve yalnızca kendi biletleri |
| Kulüp yetkilisi | Kendi kulübünün etkinlikleri, taslakları, katılımcıların adı, girip girmediği ve giriş saati (e-posta yok) |
| Yönetici | Kulüpler, yetkili atamak için e-postalar, kaldırmak için yayınlanmış etkinlikler (taslaklar ve linkli etkinliğin kodu hariç) |

Öğrenci numarası, telefon ve bölüm hiç istenmez.

### Etkinlik

- **Bilgiler:** başlık, açıklama, yer, başlangıç, bitiş, kontenjan, görünürlük.
- Başlık, açıklama, yer ve takma ad düz metin gösterilir. Linkler tıklanamaz, uzunluklar sınırlıdır.

| Bilgi | Sınır |
|---|---|
| Başlık | En fazla 80 karakter |
| Yer | En fazla 100 karakter |
| Açıklama | En fazla 2000 karakter, boş bırakılabilir |
| Kontenjan | 1 ile 1000 arası tam sayı |

- Saatler bilgisayarın saat dilimi ne olursa olsun Türkiye saatiyle girilir ve gösterilir.
- Aynı etkinliği iki kişi birden düzenlerse ikinci kaydeden, birincinin değişikliğini silemez: uyarı görür, yazdıkları ekranda kalır.
- **Durumlar:** taslak → yayında → iptal edildi. "Bitti" saklanmaz, bitiş saatinden hesaplanır.
- Yalnızca taslak silinir. Taslak, adresi bilinse bile yetkisiz kişiye açılmaz.
- Bitiş başlangıçtan sonra olmalıdır. Geçmiş bir başlangıç yayınlarken de düzenlerken de kabul edilmez.
- Kontenjan, geçerli ve kullanılmış biletlerin toplamının altına düşürülemez.

| An | Değişebilen |
|---|---|
| İlk okutmaya kadar | Bütün bilgiler |
| İlk okutmadan başlangıca kadar | Yer, açıklama, başlık, kontenjan, görünürlük; saatler kilitli |
| Başladıktan sonra | Hiçbir bilgi |

- Bitişe kadar iptal edilebilir. "Emin misin?" diye sorulur, geri alınamaz. İptalden sonra bilet okutulmaz, önceki giriş kayıtları silinmez.
- **Yayından kaldırma:** Yönetici, yayınlanmış gerçek ya da demo her etkinliği kaldırabilir. Onay ister, geri alınamaz. Kimin ne zaman kaldırdığı kaydedilir.
  - Etkinlik listede, normal adresinde ve linkinde olmayan adresle aynı yanıtı verir ve bileti okutulamaz. Kulübün yetkilisi de açamaz ve üzerinde işlem yapamaz.
  - Kulüp sayfasında adı ve "Yönetici tarafından kaldırıldı" yazısı kalır.
  - Bilet sahibi, başlık olmadan "Bu etkinlik yönetici tarafından kaldırıldı" yazısını görür.
- Yönetici, o kulübün yetkilisi değilse etkinliği düzenleyemez ve biletini okutamaz.

### Linkli etkinlik

- Gerçek etkinlikte **herkese açık** ya da **yalnızca linkle** seçilir. Demo kullanıcısının etkinliği hep yalnızca linkledir.
- Linkli etkinlik listede çıkmaz ve yalnızca tahmin edilemeyen kodlu adresinden (`/link/[kod]`) açılır. Normal etkinlik adresi yetkisiz kişiye "bulunamadı" verir, kulübün yetkilisine yönetim sayfasını açar.
- Arama motorlarına kapalıdır (`noindex`). Sayfadan başka siteye geçilirse adres iletilmez (`Referrer-Policy: no-referrer`).
- Gerçek linkli etkinliğin sayfasını linki bilen herkes görür, kaydolmak için giriş yapar.
- Yetkilinin sayfasında "Linki kopyala" düğmesi vardır. Kulüp linki yenileyebilir: eski link hemen çalışmaz, mevcut biletler geçerli kalır.
- Etkinlik herkese açık yapılırsa linki normal sayfaya yönlendirir. Yeniden linkli yapılırsa aynı link çalışmaya devam eder, normal adres hemen kapanır.

### Kayıt ve bilet

- Yer varsa bilet hemen verilir. Kulüp onayı ya da etkinlik şifresi yoktur.
- Kişinin bir etkinlikte iptal edilmemiş en fazla bir bileti olur. Yetkili kendi etkinliğine kaydolabilir.
- "Kaydol" düğmesinin yanında "Bilet şu adla kesilecek: …" yazar.
- Bilet yalnızca ekranda yazan ad, kişinin onaylı adıyla aynıysa kesilir. Farklıysa ya da ad hiç gelmediyse kesilmez: sayfa yenilenir, yeni ad ve "Adın değişmiş, kontrol edip yeniden Kaydol'a bas" görünür. İstekle gelen ad yalnızca karşılaştırılır, bilete hep veritabanındaki onaylı ad yazılır.
- Kayıt ve iptal etkinlik başlayana kadar yapılır. İptal edilen yer açılır, yeniden kaydolan yeni bilet alır. Kullanılmış bilet iptal edilemez.
- **QR** yalnızca rastgele bir token (160 bit) taşır, kişisel bilgi içermez. Bizim sunucumuzda çizilir, token hiçbir dış servise gitmez.
- **Kısa kod** rastgele 8 karakterdir, `0/O` ve `1/I/L` gibi karışan karakterleri içermez.
- Token ve kısa kod yalnızca bilet sahibinin bilet sayfasına gönderilir. İptal edilen, biten ve kaldırılan etkinliğin biletinde sahibine de gönderilmez.
- QR'ın yanında: "Bu kodu kimseyle paylaşma. İlk okutan girer, bilet bir daha kullanılamaz."
- **Kaydı iptal et** ve **Kodu yenile** bilet sayfasındadır, onay sorar ve yalnızca bilet sahibine açıktır.
- **Kodu yenile:** "Eski kodun artık çalışmayacak" onayından sonra QR ve kısa kod birlikte değişir, eskiler hemen geçersiz olur. Sınırsızdır. Kullanılmış ya da iptal edilmiş bilette ve bitmiş, iptal edilmiş ya da kaldırılmış etkinlikte çalışmaz.
- Bilet, kayıt anındaki yer ve saati saklar. Güncel bilgi farklıysa yalnızca değişeni, eskisi ve yenisiyle gösteren bir uyarı çıkar. Bilgi eski haline dönerse, etkinlik biterse, iptal edilir ya da kaldırılırsa uyarı kalkar.

### Kapı

- Okutmayı kulüp yetkilisi, etkinliğin "Bilet okut" sayfasından yapar. Başlangıçtan 2 saat önce açılır, bitişte kapanır.
- Kamera izni yoksa sayfa doğrudan kod girme alanını gösterir. Kod her zaman elle de girilebilir.
- Kamera ve elle yazılan kod aynı işlemi kullanır. İşlem QR token'ını da kısa kodu da kabul eder. Kısa kod küçük harfle, boşluklu ya da tireli yazılabilir.
- Ne zaman ve kimin okuttuğu kaydedilir. Okutanın adı sitede gösterilmez.

| Sonuç | Görünüm | Bilet kullanılır mı? |
|---|---|---|
| Geçerli | Yeşil, bilet sahibinin adı | **Evet** |
| Zaten kullanıldı | Sarı, bilet sahibinin adı, ilk giriş saati ve "10 saniye önce" gibi geçen süre | Hayır |
| Geçersiz | Kırmızı, "Öğrenciden bilet sayfasını yeniden açmasını iste" | Hayır |
| İptal edilmiş | Kırmızı | Hayır |
| Bu bilet başka etkinliğe ait | Kırmızı, kişinin adı ve hangi etkinlik olduğu yazmaz | Hayır |
| Bağlantı yok, bilet kontrol edilemedi | Gri | Bilinmiyor; bağlantı gelince yeniden okutulur |

- Her sonuçta renk yanında yazı ve simge bulunur. Görevli "Sıradaki"ye basmadan yeni bilet okunmaz.
- "Zaten kullanıldı" sonucunda ad da yazar: internet yavaşken ilk cevap kaybolursa görevli adı ancak burada görür.
- Sayfada "32 / 50 giriş yaptı" biçiminde bir sayaç vardır. 50, kontenjan değil kayıtlı kişi sayısıdır. Her sonuçta yenilenir, başka görevlinin okuttukları da sayılır.
- Okutma kapalıysa nedeni yazar: henüz açılmadıysa ne zaman açılacağı, bittiyse ya da iptal edildiyse o.
- **Katılımcı listesi** ad, girip girmediği ve giriş saatini gösterir. Yalnızca o kulübün yetkilisi açar.
- **Bilinen eksik:** Ad, okutmadan sonra görülür. Ad uyuşmazsa bilet yine de kullanılmıştır; gerçek sahibi gelirse görevli kimliğe bakıp elle karar verir.

### Aynı anda gelen istekler

Kayıt, bilet iptali, okutma, kod yenileme, etkinlik yayınlama, düzenleme, link yenileme, iptal ve kaldırma aynı yolu izler:

1. Transaction başlar.
2. Önce **etkinlik satırı** kilitlenir (`SELECT … FOR UPDATE`), sonra gerekiyorsa bilet satırı. Sıra hep aynıdır, böylece işlemler birbirini sonsuza kadar beklemez.
3. Kurallar kilit alındıktan **sonra** kontrol edilir.
4. Değişiklik yazılır, transaction biter.

| Aynı anda gelen | Sonuç |
|---|---|
| İptal ve düzenleme | Önce işlenen geçerlidir. İptal önceyse düzenleme kaydedilmez, düzenleme önceyse iptal eden uyarı görür ve güncel hale bakıp yeniden dener |
| Link yenileme ve başka bir değişiklik | Önce işlenen geçerlidir. Diğeri uyarı görür ve güncel hale bakıp yeniden dener |
| Kaldırma ve başka bir değişiklik | Etkinlik her durumda kaldırılmış kalır. Kaldırma sürüme bakmaz: değişiklik önceyse ardından yine kaldırılır, kaldırma önceyse değişiklik reddedilir |
| Son yer için iki kayıt | Biri bilet alır, diğeri "kontenjan doldu" görür |
| Dolu etkinlikte bilet iptali ve kayıtlar | Açılan tek yeri, iptalden sonra işlenen ilk kayıt alır. Kontenjan aşılmaz |
| Bilet iptali ve kod yenileme | Önce işlenen geçerlidir. İptal önceyse yenileme reddedilir, yenileme önceyse bilet yine iptal edilir |
| Son yere kayıt ve kontenjan düşürme | Önce işlenen geçerlidir. Kayıt önceyse kontenjan kayıtlı sayısının altına inmez, düşürme önceyse kişi "kontenjan doldu" görür |
| Aynı bilete iki okutma | Biri "geçerli", diğeri "zaten kullanıldı" görür |
| Okutma ve bilet iptali | Önce işlenen geçerlidir. Okutma başlangıçtan 2 saat önce açıldığı, iptal ise başlangıca kadar yapılabildiği için ikisi aynı ana denk gelebilir. Okutma önceyse iptal reddedilir, iptal önceyse kapıda "iptal edilmiş" çıkar |
| Okutma ve etkinliğin iptali ya da kaldırılması | Önce işlenen geçerlidir. Okutma önceyse giriş kaydı kalır, etkinlik yine iptal edilir ya da kaldırılır. Okutma sonraysa bilet kullanılmaz |
| Okutma ve kod yenileme | Önce okutulduysa yenileme reddedilir, önce yenilendiyse eski kod geçersizdir |
| İlk okutma ve saat değişikliği | Önce işlenen geçerlidir. Okutma önceyse yetkili "Bu sırada ilk bilet okutuldu, saat artık değiştirilemez" görür |

### Demo

- "Demo olarak dene"ye basan kişi takma ad yazar ve kendine özel geçici hesap alır. Çerezler silinirse hesaba dönülemez.
- Kişi öğrenci ve kulüp görünümü arasında geçer, yetkileri de sunucuda değişir. Kulüp görünümünde yalnızca hazır demo kulübünün yetkisini alır.
- Ayrı bir sistem yoktur: kullanıcı, kulüp ve etkinlikte demo işareti vardır.
- **Demo etkinliğine yalnızca demo hesabı, gerçek etkinliğe yalnızca Google hesabı kaydolur.** Yanlış hesaba nedeni yazılır:
  - Demo hesabı gerçek etkinlikte: "Bu etkinliğe kaydolmak için Google ile giriş yap."
  - Google hesabı ya da ziyaretçi demo linkinde: etkinlik gösterilmez, "Bu bir demo etkinliği" yazısı ve "Demo olarak dene" düğmesi çıkar. Demoya girince aynı linke döner.
- Demo kullanıcısının listesinde yalnızca hazır örnek etkinlikler görünür. Gerçek etkinliğin sayfasını adresinden görebilir.
- Örnek etkinlikleri hiçbir demo kullanıcısı değiştiremez ve okutamaz. Biri demoya girince tarihi yaklaşanlar sunucuda ileri alınır. Biletlerdeki kayıt anı bilgisi de birlikte güncellenir, değişiklik uyarısı çıkmaz.
- Demo kullanıcısı yalnızca kendi açtığı etkinliği görür, yönetir ve okutur. Başlangıç varsayılan olarak 1 saat sonrasıdır, okutma hemen denenebilir.
- Aynı anda en fazla 3 aktif etkinlik (taslak ya da yayında, bitmemiş) açabilir.
- Aynı IP adresinden saatte en fazla 20 demo hesabı açılabilir.
- Demo yönetici sayfasındaki tek ayarla açılıp kapanır. Varsayılan olarak kapalıdır ve **5.3 bitene kadar yayında kapalı kalır**. Kapalıyken yeni hesap açılamaz, mevcut demo hesapları işlem yapamaz.
- Bütün demo sayfalarında "DEMO" etiketi bulunur, sayfalar arama motorlarına kapalıdır.

### Veri ve gizlilik

| Veri | Süre |
|---|---|
| Hesap | Silme isteğine kadar ya da 1 yıl giriş yapılmazsa (yöneticiler hariç) |
| Biletteki ad ve hesap bağı | Etkinlikten 6 ay sonra silinir, sayılar kalır |
| Demo hesabı ve verileri | 7 gün |
| Hız sınırı için IP | En geç ertesi günkü temizlikte silinir |

- Temizlik 5.3'ten itibaren her gün otomatik çalışır. Demo yayında ancak bundan sonra açılır.
- Silinecek hesabın gelecekteki etkinliklerdeki geçerli biletleri önce iptal edilir, yeri açılır.
- Gizlilik sayfası şunları yazar: hangi veri neden tutuluyor, nerede (Neon ve Vercel, yurt dışı), ne kadar süre, oturum ve hız sınırı için IP kullanımı, silme isteği ve uygunsuz içerik için iletişim e-postası.
- Gizlilik metni hukuki danışmanlık değildir. Kampüs çapında gerçek kullanımdan önce okulun ilgili birimine danışılır.

---

## Tasarım

Sitenin görünümü: [docs/tasarim/afis-ekranlar.png](docs/tasarim/afis-ekranlar.png). Görünen her adım buna bakar.
Şekiller ve renkler: [tasarim/afis-sekilleri.tsx](tasarim/afis-sekilleri.tsx) (25 şekil, düz renk ve 6 renk). Hepsi `/tasarim` sayfasında görünür.

### Genel

- Zemin beyaz, yazı `#111111`.
- Ana düğme siyah ve yuvarlaktır. İkinci düğme beyaz ve 2px siyah çerçevelidir. Dokunulan her şey en az 44px'tir.
- Başlıklar Unbounded 700, diğer yazılar Onest. İkisi de `next/font` ile, `latin` ve `latin-ext` (ş, ğ, ı için) olarak yüklenir.
- shadcn/ui parçaları `tasarim/ui/` klasöründedir ve bu tasarıma uydurulmuştur. Yalnızca gereken parça eklenir.

### Afiş

- **Telefon:** afişler boydan boya alt alta durur, şekil sağdadır.
- **Bilgisayar:** afişler yuvarlak köşeli kartlardır, yazı üstte, şekil sağ alttadır.
- İlk etkinlik daha büyüktür.
- Yazı şeklin üstüne binmez. Uzun başlık küçülür ve satıra bölünür.
- Aynı renkte iki afiş arka arkaya gelirse aralarında 4px beyaz boşluk olur.
- Düz renkte şekil yerine etkinliğin gün sayısı büyük ve soluk yazılır.
- "Bilet okut" sayfasında afiş ve afiş renkleri kullanılmaz. Orada yeşil, sarı ve kırmızı yalnızca bilet sonucunu gösterir.

### Şekil ve renk seçimi

- Her kulübün varsayılan şekli ve rengi vardır, yönetici kulübü eklerken seçer ve sonradan düzeltebilir (2.1). Seçilmezse düz mavi olur.
- Seçim ekranı görseldeki "Afiş seçme" ekranına benzer: üstte canlı afiş, altında renkler ve şekiller. Etkinliğin günü olmadığı için kulübün düz afişinde sayı yazılmaz.
- Etkinlik kulübün afişiyle başlar, yetkili şekli ve rengi değiştirebilir (2.2).
- Veritabanında yalnızca anahtar saklanır (örneğin `satranc` ve `mavi`). Sunucu listede olmayan değeri reddeder. SVG, dosya ya da renk kodu kabul edilmez.

---

## Tablolar

Adlar taslaktır, her tablo gerektiği adımda oluşturulur. Zamanlar `timestamptz` olarak saklanır.

| Tablo | Önemli alanlar | Adım |
|---|---|---|
| `user` | ad (Google), onaylanan ad, e-posta, `is_admin`, `is_demo`, `demo_view`, son giriş | 1.3, 1.4, 2.1, 5.1 |
| `session`, `account`, `verification` | Better Auth'un kendi tabloları | 1.3 |
| `club` | ad, `name_key` (adın harf farkı silinmiş hali, tekil), varsayılan afiş (`poster_shape`, `poster_color`; seçilmezse `duz` ve `mavi`), `is_demo` | 2.1 |
| `club_member` | `club_id`, `user_id`; ikisi birlikte tekil | 2.1 |
| `event` | `club_id`, `created_by`, bilgiler, afiş (`poster_shape`, `poster_color`; kulübünkiyle başlar), `status`, `version` (her kayıtta artar, eski formun üzerine yazmasını engeller), `visibility`, `link_code` (tekil), `removed_at`, `removed_by`, `is_demo`, `is_sample` | 2.2, 2.3b, 2.4, 5.1, 5.2 |
| `ticket` | `event_id`, `user_id`, `holder_name`, `status` (geçerli, kullanıldı, iptal), `qr_token` (tekil), `short_code` (tekil), kayıt anındaki yer ve saatler, `used_at`, `used_by` | 3.1, 3.2, 4.1 |
| `app_setting` | demo açık/kapalı | 5.1 |
| `demo_rate_limit` | IP, zaman aralığı, sayı | 5.1 |

**Veritabanının da koruduğu kurallar:**
- `ticket`: iptal edilmemiş biletlerde `(event_id, user_id)` tekildir.
- Bileti olan etkinlik ve hesap doğrudan silinemez. Hesap silinirken önce biletteki ad ve hesap bağlantısı boşaltılır.
- `event`: bitiş başlangıçtan sonradır, kontenjan en az 1'dir, linkli etkinliğin kodu vardır.
- `ticket.user_id` ve `holder_name` boş olabilir, çünkü 6 ay sonra silinir.

---

## Güvenlik

| Kötüye kullanım | Önlem | Kanıtlayan test |
|---|---|---|
| Öğrenci, yetkili ya da yönetici başkasının biletini açar | Bilet, sahibiyle birlikte sorgulanır | 3.2: sahibi olmayan herkes, olmayan biletle aynı yanıtı alır |
| Biletin kodu başka bir sayfadan, adresten ya da dış servisten sızar | Kodlar yalnızca sahibinin bilet sayfasına gider, QR sunucumuzda çizilir | 3.2: kodlar başka hiçbir yanıtta ve adreste yoktur, bilet sayfası dışarıya istek göndermez |
| Yetkili başka kulübün etkinliğini yönetir | Kulüp formdan değil veritabanındaki etkinlikten, yetki kulüp üyeliğinden, her istekte okunur | 2.2: A kulübünün yetkilisi, B kulübünün taslağını istekle değiştiremez ve silemez |
| Kullanıcı kendini yönetici yapar | Yöneticilik yalnızca komutla verilir. Alan Better Auth'ta `input: false` olduğu için istekle gelen değer kabul edilmez | 2.1: istekle gönderilen `is_admin`, Better Auth'un kullanıcı güncelleme adresinde de işe yaramaz |
| Yönetici işlemi, sayfa açılmadan doğrudan istekle çağrılır | Her işlem yöneticiliği kendi içinde, veritabanından kontrol eder | 2.1: yakalanan yönetici isteği başka hesapla gönderilince "bulunamadı" verir, hiçbir şey değişmez |
| Yayın bağlantısı komut geçmişinde kalır | Komut bağlantıyı ve e-postayı kendisi sorar, yazılan bağlantı ekranda görünmez | 2.1: komut satırından verilen değer kabul edilmez |
| Taslağın adresi tahmin edilir | Taslak yalnızca yetkiliye açılır | 2.2: yetkisiz kişi "bulunamadı" görür, var olan ve olmayan adresin yanıtı aynıdır |
| Etkinlik sayfası herkese açılınca taslak sekme başlığından ya da link önizlemesinden sızar | Sayfa ve başlık aynı kontrolden geçer, tek soru sorulur: "bu kişi bunu görebilir mi?" | 2.3: önizleme botlarına da taslak ve olmayan adres aynı yanıtı verir |
| Linkli etkinlik normal adresinden açılır | Yetkisiz kişiye yalnızca kodlu adres açılır | 2.3b: normal adres, olmayan adresle aynı yanıtı verir |
| Linkin kodu tahmin edilir ya da sızar | Kod sunucuda güvenli rastgele üretilir (160 bit), yalnızca yetkilinin sayfasına yazılır, yenilenebilir | 2.3b: kod yetkisiz yanıtlarda yoktur; yenilenen eski link "bulunamadı" verir |
| Yönetici olmayan biri etkinliği kaldırır | Yöneticilik işlemin içinde, satır kilitlendikten sonra veritabanından okunur | 2.4: yakalanan kaldırma isteği başka hesapla gönderilince "bulunamadı" verir, hiçbir şey değişmez |
| Kaldırılan içerik eski adresinden, linkinden ya da önizlemesinden görünür | Kaldırılmış etkinlik, etkinliği okuyan ortak sorguda elenir | 2.4: bütün adresler olmayan adresle aynı yanıtı verir, kulübün yetkilisine de |
| Yetkili, kaldırılan etkinliği düzenleyerek geri getirir | Kaldırma satır kilidiyle yazılır, kaldırılmış etkinlikte hiçbir işlem yapılmaz | 2.4: eşzamanlı kaldırma ve düzenleme testi |
| Giriş sonrası sahte siteye yönlendirme | Yalnızca site içi dönüş adresi | 1.3: dış adres verilince ana sayfaya döner |
| Açıklamaya zararlı kod ya da link yazılır | Düz metin gösterim, uzunluk sınırı | 2.2: HTML ve link düz yazı olarak görünür |
| Şekil ya da renk alanına SVG veya kod yazılır | Yalnızca listedeki anahtarlar kabul edilir | 2.1 ve 2.2: listede olmayan şekil ya da renk reddedilir |
| Kontenjan aynı anda gelen isteklerle aşılır | Etkinlik satırı kilitlenir | 3.1: eşzamanlı kayıt testi |
| Linkli etkinliğe linki olmayan biri istekle kaydolur | Kayıt isteği etkinliğin kimliğini değil linkin kodunu taşır, kod kilit alındıktan sonra kontrol edilir | 3.1: eski kodla ya da yalnızca kimlikle gelen istek "bulunamadı" alır |
| Linkin kodu, kaydolmak için giriş yaparken başka siteye sızar | Dönüş adresi sunucuda saklanır, Google'a gönderilmez. Giriş ve ad onayı sayfaları adreslerini başka siteye iletmez | 3.1: Google'a giden istekte kod yoktur |
| Başka öğrenci ya da başka kulüp kimlerin kaydolduğunu öğrenir | Sayfalara yalnızca kayıtlı sayısı ve kişinin kendi bileti gönderilir. Adlar yalnızca katılımcı listesindedir, onu kulübün yetkilisi açar | 3.1: etkinlik ve kulüp sayfalarında ad ve e-posta yoktur; 4.1: listeyi başkası açamaz, listede e-posta ve kod yoktur |
| Başkası bileti iptal eder ya da kodunu değiştirir | İşlem bileti, sahibiyle birlikte sorgular | 3.3: yakalanan istek başka hesapla gönderilince olmayan biletle aynı yanıtı verir, hiçbir şey değişmez |
| Bir bilet iki kez kullanılır | Etkinlik ve bilet satırı kilitlenir | 4.1: eşzamanlı okutma testi |
| Yetkisi alınan görevli açık kalmış sayfasından okutur | Yetki her okutmada, kilitten sonra veritabanından okunur | 4.1: açık sayfadan ve istekle okutma reddedilir |
| Bilet kodu kapıda adrese ya da loga yazılır | Kod isteğin gövdesinde gider. Kodu taşıyan sorgu hata verirse hatanın metnine kod yazılmaz | 4.1: adreste ve hata metninde kod yoktur |
| Kapıda cevap gelmeyince bilet geçerli sanılır | Tanınmayan her cevap "Bağlantı yok" sayılır, istek 10 saniyede bırakılır | 4.1: kopan, geciken ve bozuk cevap testleri |
| QR ekran görüntüsü çalınır | Kod yenileme, tek kullanım, görevlinin ad kontrolü | 3.3: yenilenen eski kod geçersiz |
| Bilet kodu tahmin edilir | Güvenli rastgele token (160 bit) ve kod, okutma yalnızca etkinliğin yetkilisine açık | 3.2: kodların biçimi ve rastgeleliği; 4.1: yetkisiz okutma reddedilir |
| Demo hesabı gerçek kontenjanı doldurur | Kayıt transaction'ında hesap ve etkinlik türü karşılaştırılır | 5.1: iki yön için de test |
| Toplu demo hesabı açılır | IP başına hız sınırı, kapatma ayarı | 5.1: 21. hesap reddedilir, kapalıyken işlem yapılamaz |
| Demoda uygunsuz içerik yayılır | Yalnızca linkle erişim, yayından kaldırma | 5.2: listede görünmez; 2.4: kaldırılan açılmaz |
| Temizlik adresi dışarıdan çağrılır | Gizli anahtar olmadan çalışmaz | 5.3: anahtarsız istek reddedilir |
| Test için oturum açma yöntemi yayında kullanılır | Uygulamada test girişi yoktur; oturumu yalnızca `tests/` içindeki yardımcı, test veritabanında açar | 1.3: test oturumu başka anahtar ve veritabanıyla çalışan sitede reddedilir |
| Testler gerçek veriyi siler ya da bozar | Ayrı test veritabanı; adı `_test` ile bitmiyorsa testler başlamaz | 1.2: yanlış veritabanıyla testler durur |
| Önizleme sürümü yayın verisine ulaşır | Yayın bağlantısı Vercel'de yalnızca Production ortamında tanımlıdır | 1.2: Vercel ortam ayarları gösterilir |
| Kamera görüntüsü ya da başka QR'ların içindeki yazı dışarı çıkar | Görüntü telefonda okunur, sunucuya yalnızca token biçimindeki yazı gider | 4.2: okutma isteğinde menü QR'ının yazısı yoktur, dışarıya istek gitmez |
| Yayının giriş ayarları önizlemede kullanılır | Ayarlar yalnızca `test` branch'ine verilir, derlemedeki kontrol gerisini durdurur | 4.2: başka branch'te ayar varsa ya da adres yayınınkiyse derleme durur |
| Şifre ve anahtarlar GitHub'a gider | `.env.local` git dışında, Claude'a okuma yasağı | 1.1b: `git check-ignore` ve deny kuralı gösterilir |

---

## Adımlar

Her adımın listesi tamamlanınca "bitti" sayılır. **Test** otomatik kontroldür, **Sen** proje sahibinin sitede denediğidir. Önceki testlerin hepsi her adımda geçmeye devam eder.

### Aşama 1: Temel

#### 1.1 Boş site yayında
Next.js projesi, herkese açık GitHub deposu ve Vercel bağlantısı. Başka hiçbir şey eklenmez. Klasör boş olmadığı için proje geçici klasörde oluşturulup taşınabilir; `SPEC.md`, `docs/` ve `.claude/` korunur.

- [x] Test: `npm run build` hatasız biter.
- [x] `.env.local` git tarafından yok sayılır.
- [x] Sen: yayındaki adresi telefonda açarsın.

#### 1.1b Çalışma düzeni
- Kısa `CLAUDE.md`: `@AGENTS.md`, komutlar, çalışma kuralları, "önce `SPEC.md`'de ilgili adımı oku".
- Her push'ta test çalıştıran GitHub Actions ve ilk basit test.
- İş biterken TypeScript kontrolü yapan Stop hook'u. Başka hook eklenmez.
- `.env.local` okumayı engelleyen deny kuralı.

- [x] Test: GitHub Actions bir push'ta yeşil olur.
- [x] Kanıt: bilerek yapılan tip hatasını Stop hook'u yakalar, hata sonra geri alınır.
- [x] Kanıt: `.env.local` okuma denemesi engellenir (içinde gerçek değer yokken denenir).
- [x] Sen: GitHub'da yeşil işareti görürsün.

#### 1.2 Veritabanları
Neon'da geliştirme, test ve yayın veritabanları, Drizzle ve ilk migration. Bağlantı, satır kilidi ve etkileşimli transaction desteklemelidir (`neon-ws`; içe aktarma yolu kurulu sürümün dokümanından doğrulanır). `neon-http` kullanılmaz.

| Veritabanı | Kim kullanır | Bağlantı nerede durur |
|---|---|---|
| Geliştirme | Bilgisayar, Vercel önizlemeleri, `test` adresi | `.env.local`, Vercel Preview ortamı |
| Test | Yalnızca otomatik testler | `.env.local` içinde `TEST_DATABASE_URL`, GitHub Actions secret |
| Yayın | Yalnızca yayındaki site | Yalnızca Vercel Production ortamı |

**Testler**
- Vitest de Playwright'ın açtığı site de yalnızca `TEST_DATABASE_URL` kullanır. Bu değer yoksa, geliştirme bağlantısıyla aynıysa ya da veritabanı adı `_test` ile bitmiyorsa testler başlamadan durur.
- Migration'lar testlerden önce test veritabanında çalışır.
- GitHub Actions'ta aynı anda tek test çalışması olur, böylece çalışmalar birbirinin verisini bozmaz.

**Migration**
- Migration dosyası geliştirme veritabanında denenir ve kodla aynı PR'da gelir.
- Yayın migration'ı elle çalıştırılmaz. PR merge edilince Vercel'in **Production** derlemesi önce migration'ı, sonra site derlemesini çalıştırır. Önizleme derlemeleri migration çalıştırmaz.
- Migration başarısız olursa derleme durur ve eski site yayında kalır.
- Migration çalışırken eski site hâlâ açıktır. Bu yüzden değişiklikler eski kodu bozmamalıdır: önce yeni alan eklenir, kullanılmayan alan daha sonraki bir PR'da silinir.

- [x] Test: migration boş veritabanında çalışır.
- [x] Test: geliştirme bağlantısı ya da adı `_test` ile bitmeyen bir veritabanı verilince testler başlamaz.
- [x] Test: Production dışındaki derleme migration çalıştırmaz.
- [x] Kanıt: Vercel'de yayın bağlantısı yalnızca Production ortamında tanımlıdır (değerler gösterilmez).
- [x] Kanıt: merge sonrası Production derleme kaydında migration'ın çalıştığı görünür.
- [x] Test: bir transaction `FOR UPDATE` ile satırı kilitler, ikincisi onu bekler.
- [x] Kanıt: sunucu yayında gerçekten Frankfurt'ta çalışır. Veritabanına bağlanan sayfanın yanıtındaki `x-vercel-id` başlığında, isteği karşılayan ilk bölgeye değil, kodun çalıştığı ikinci bölgeye bakılır: `fra1` olmalıdır.
- [x] Sen: yayındaki sitede "veritabanı bağlı" yazısını görürsün (1.3'te kaldırılır).

#### 1.3 Google ile giriş ve basit gizlilik sayfası
Google giriş ayarı yalnızca test kullanıcılarına değil herkese açılır. İletişim e-postası için ayrı bir adres kullanılması önerilir.

**Testlerde oturum açma:** Testler Google'a girmez. `tests/` içindeki bir yardımcı, test veritabanında kullanıcı ve oturum oluşturur ve yalnızca teste ait bir anahtarla imzalanmış çerezi tarayıcıya verir. Uygulamaya test girişi için sayfa, adres ya da açma ayarı **eklenmez**, bu yüzden yayında açılabilecek bir şey yoktur. Better Auth'un hazır test aracı uygunsa yalnızca `tests/` içinde kullanılır.

- [x] Test: girişsiz kişi korumalı sayfadan girişe yönlendirilir.
- [x] Test: test oturumu, yayındaki gibi başka anahtar ve veritabanıyla çalışan sitede reddedilir.
- [x] Test: yardımcı, test veritabanı dışında çalışmaz ve `tests/` dışındaki kod onu içe aktaramaz.
- [x] Test: Google dışında giriş yolu (örneğin e-posta ve şifre) kapalıdır.
- [x] Kanıt: test çerezi yayındaki siteye gönderilir ve giriş sayfasına yönlendirilir.
- [x] Test: site içi dönüş adresi çalışır, dış adres kabul edilmez.
- [x] Sen: yayında giriş ve çıkış yapar, gizlilik sayfasını okursun.

#### 1.4 Ad onayı ve profil
- [x] Test: ad onaylanmadan devam edilemez; boş ve çok uzun ad reddedilir.
- [x] Test: ad onayı araya girince dönüş adresi korunur.
- [x] Sen: adını onaylar, profilden değiştirirsin.

#### 1.5 Tasarım
[Tasarım](#tasarım) bölümündeki görünüm mevcut sayfalara uygulanır: ana sayfa, giriş, ad onayı, profil, gizlilik. Sayfaların çalışma şekli değişmez, ana sayfada sahte etkinlik olmaz. Bütün şekilleri ve renkleri gösteren `/tasarim` sayfası eklenir. Tablo oluşturulmaz, shadcn/ui kurulmaz.

- [x] Test: bütün şekil ve renk birleşimleri hatasız çizilir.
- [x] Test: listede olmayan şekil ve renk anahtarı reddedilir.
- [x] Test: afişte yazı şeklin üstüne binmez; aynı renkte arka arkaya gelen afişlerin arasında 4px boşluk vardır.
- [x] Test: dokunulan her şey en az 44px'tir.
- [x] Test: `/tasarim` sayfası `noindex` taşır ve hiçbir sayfada linki yoktur.
- [x] Kanıt: değişen sayfaların telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: siteyi ve `/tasarim` sayfasını telefonda ve bilgisayarda açarsın.

### Aşama 2: Kulüp ve etkinlik

#### 2.1 Yönetici, kulüp, yetkili
> Başlarken: `/effort high`. Bitince: commit, sonra yeni oturumda `/code-review`.

shadcn/ui burada kurulur, yalnızca gereken parçaları eklenir ve [Tasarım](#tasarım) bölümüne uydurulur.

**Yetki**
- Yönetici kontrolü sayfada ve her işlemin içinde, sunucuda yapılır. Yönetici olmayan "bulunamadı" görür.
- `is_admin`, Better Auth'ta `input: false`'tur.
- Yönetici sayfasının linkini yalnızca yönetici görür.

**Kulüp**
- Eklerken ad, şekil ve renk seçilir, afiş canlı görünür. Ekran, görseldeki "Afiş seçme" ekranına benzer.
- Kulübün adı ve afişi sonradan düzeltilebilir.
- Aynı adla ikinci kulüp eklenemez, büyük küçük harf farkı sayılmaz. Bunu veritabanı da korur.
- Yetkili atarken e-postadaki boşluk ve büyük harf sorun çıkarmaz. Kişi hiç giriş yapmamışsa bu açıkça yazılır.

**Yönetici komutu** (`npm run yonetici`)
- Veritabanı bağlantısını (gizli girişle) ve e-postayı kendisi sorar. Değerler dosyaya ya da komut geçmişine yazılmaz, komut satırından kabul edilmez.
- Geliştirme mi yayın mı olduğunu yazar ve onay ister. Kişi zaten yöneticiyse aynı komut yöneticiliği geri alır.
- Yayında yalnızca proje sahibi çalıştırır.

- [x] Test: yönetici olmayan yönetici sayfasını açamaz ve işlemlerini çağıramaz, "bulunamadı" görür.
- [x] Test: yönetici sayfasının linkini yalnızca yönetici görür.
- [x] Test: istekle gönderilen `is_admin` yok sayılır; Better Auth'un kullanıcı güncelleme adresinden de değiştirilemez.
- [x] Test: giriş yapmamış kişinin e-postası atanamaz ve nedeni yazılır; e-postadaki boşluk ve büyük harf sorun çıkarmaz.
- [x] Test: kaldırılan yetki ve geri alınan yöneticilik hemen geçersiz olur.
- [x] Test: listede olmayan şekil ya da renk reddedilir; seçilmezse kulüp düz mavi olur.
- [x] Test: aynı adla ikinci kulüp, harf farkıyla ya da aynı anda gelse bile eklenemez; ad ve afiş sonradan düzeltilebilir.
- [x] Test: seçilen ad, şekil ve renk afişte hemen görünür.
- [x] Test: yönetici komutu veritabanının türünü yazar, onaysız değişiklik yapmaz, yöneticiliği verir ve geri alır.
- [x] Kanıt: yönetici sayfalarının telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: komutla yönetici olur, kulüp ekler, yetkili atar ve kaldırırsın.

#### 2.2 Taslak

**Sayfalar**

| Adres | İçindeki |
|---|---|
| `/kulup` | Kişinin yetkili olduğu kulüpler. Linki ana sayfadadır, yalnızca yetkili görür |
| `/kulup/[id]` | Kulübün taslakları afiş olarak. Buradan eklenir, düzenlenir ve onay sorularak silinir |
| `/kulup/[id]/yeni` | Yeni taslak formu |
| `/etkinlik/[id]` | Taslağın kendisi. 2.3'te yayınlanınca herkese açılan sayfa da bu olur |
| `/etkinlik/[id]/duzenle` | Düzenleme formu |

**Yetki**
- Kontrol hem sayfada hem her işlemin içinde, sunucuda yapılır. Kulüp formdan değil, veritabanındaki etkinlikten okunur.
- Yetkisi kaldırılan kişi, açık kalan sayfasından da işlem yapamaz. Yönetici, o kulübün yetkilisi değilse yapamaz.
- Yetkisiz kişi, var olan ve olmayan taslak adresinde aynı yanıtı alır.

**Form**
- Etkinlik kulübün afişiyle başlar. 2.1'deki renk ve şekil seçimi yeniden kullanılır, afiş canlı görünür. Düz renkte gün sayısı seçilen tarihten gelir.
- Hata çıkınca, bağlantı kopsa bile, yazılanlar kaybolmaz.
- Taslak başka yerde değiştiyse üzerine yazılmaz.
- Görünürlük seçimi 2.3b'de, yayınlama 2.3'te gelir.

- [x] Test: ziyaretçi, öğrenci ve başka kulübün yetkilisi taslağı açamaz ve değiştiremez.
- [x] Test: A kulübünün yetkilisi, B kulübünün taslağını istekle değiştiremez ve silemez, B kulübüne taslak ekleyemez.
- [x] Test: yetkisi kaldırılan kişi açık kalan sayfasından işlem yapamaz; kulübün yetkilisi olmayan yönetici de yapamaz.
- [x] Test: yetkisiz kişi, var olan ve olmayan taslak adresinde aynı yanıtı alır.
- [x] Test: "Kulüplerim" linkini yalnızca yetkili görür; birden fazla kulübü olan hepsine ulaşır.
- [x] Test: bitişi başlangıçtan önce olan ve kontenjanı 1'den küçük etkinlik reddedilir.
- [x] Test: başlangıcı geçmişte olan ve kontenjanı 1000'den büyük etkinlik reddedilir.
- [x] Test: açıklamadaki HTML ve link düz yazı olarak görünür; uzunluk sınırı çalışır.
- [x] Test: etkinlik kulübün afişiyle başlar; listede olmayan şekil ya da renk reddedilir.
- [x] Test: afiş yazdıkça ve seçtikçe değişir; düz renkte seçilen tarihin günü yazar.
- [x] Test: tarayıcının ve sunucunun saat dilimi farklıyken de girilen ve görünen saat Türkiye saatidir.
- [x] Test: hata çıkınca yazılanlar kaybolmaz; başka yerde değişen taslağın üzerine yazılmaz.
- [x] Test: silme onay sorar, vazgeçilirse taslak kalır.
- [x] Kanıt: yeni sayfaların telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: taslak oluşturur, düzenler ve silersin.

#### 2.3 Yayınlama, liste, iptal

**Ana sayfa**
- Yayındaki etkinlikler görseldeki gibi afiş olarak listelenir. En yakın tarihli en üstte ve büyüktür.
- "Bu hafta" ve "Daha sonra" ayrı durur. Hafta, Türkiye saatiyle pazar gecesi biter. "Bu hafta ne var?" başlığı ilk grubun da başlığıdır.
- Taslak, biten ve iptal edilen etkinlik listede yoktur. Başlamış ama bitmemiş etkinlik listede kalır.
- Hiç etkinlik yoksa kısa bir yazı ve süs afişleri görünür. Sahte etkinlik yazılmaz.
- Liste önbelleğe alınmaz: yayınlama, düzenleme ve iptal hemen görünür.

**Etkinlik sayfası** (`/etkinlik/[id]`)
- Yayınlanınca herkes açar. İptal edilen etkinlik adresinden açılır ve "İptal edildi" yazar. Yazı kırmızı ve belirgindir, kulüp sayfasındaki afişte de kırmızı etiket olur.
- Taslak gizli kalır: yetkisiz kişi taslakla olmayan adres arasında sayfada, sekme başlığında ve link önizlemesinde fark görmez.
- Kaydol düğmesi 3.1'de gelir, o zamana kadar yerine düğme konmaz. Kalan yer yerine kontenjan yazar.

**Yetkili**
- Yayınlama ve iptal etkinliğin sayfasından yapılır ve onay sorar. İptal penceresi geri alınamadığını yazar.
- Kulüp sayfasında taslaklar, yayındakiler ile geçmiş ve iptal edilenler ayrı durur.
- Yayınlama, düzenleme ve iptal 2.2'deki gibi satır kilidi ve sürüm kontrolüyle çalışır. Etkinlik başka yerde değiştiyse işlem yapılmaz, nedeni yazar.
- "Başladı mı, bitti mi" kontrolü kilitten sonra sunucunun saatiyle yapılır.

- [x] Test: taslak listede görünmez; geçmiş tarihli etkinlik yayınlanamaz ve geçmişe alınamaz.
- [x] Test: yayınlanan etkinlik silinemez; iptal geri alınamaz; biten etkinlik iptal edilemez.
- [x] Test: başlayan etkinlik düzenlenemez; saatler Türkiye saatiyle görünür.
- [x] Test: en yakın etkinlik en üstte ve büyüktür; "Bu hafta" ve "Daha sonra" ayrıdır; bitenler ve iptal edilenler listede yoktur.
- [x] Test: etkinlik yokken yazı ve süs afişleri görünür, sahte etkinlik görünmez.
- [x] Test: yayınlama, düzenleme ve iptal listede hemen görünür.
- [x] Test: yayınlanan etkinliği ziyaretçi açar; iptal edilen adresinden açılınca "İptal edildi" yazar.
- [x] Test: yetkisiz kişi taslakla olmayan adres arasında sayfada, sekme başlığında ve link önizlemesinde fark görmez.
- [x] Test: yetkisiz ve yetkisi kaldırılmış kişi yayınlayamaz, düzenleyemez ve iptal edemez.
- [x] Test: yayınlama ve iptal onay sorar, vazgeçilirse bir şey değişmez.
- [x] Test: kulüp sayfasında üç grup ayrı durur.
- [x] Test: aynı anda gelen iptal ve düzenlemeden yalnızca biri yapılır; eski sayfadan yayınlanmaz ve iptal edilmez.
- [x] Test: işlem kilidi beklerken etkinlik başlar ya da biterse reddedilir.
- [x] Kanıt: ana sayfa, etkinlik ve kulüp sayfalarının telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: gizli sekmede etkinliği görür, sonra iptal edersin.

#### 2.3b Linkli etkinlik
Demo aynı yapıyı kullanacak.

**Form**
- "Herkese açık" ya da "Yalnızca linkle" seçilir, altlarında birer cümle açıklama yazar. Varsayılan herkese açıktır, mevcut etkinlikler de öyle kalır.

**Link** (`/link/[kod]`)
- Kod sunucuda güvenli rastgele üretilir ve 160 bittir. Etkinliğin kimliğinden ya da adından tahmin edilemez.
- Yetkisiz kişi linkli etkinliğin normal adresinde, olmayan adresle aynı yanıtı alır. Sekme başlığı ve link önizlemesi de buna dahildir. Kod, yetkisiz kişiye giden hiçbir yanıtta yoktur.
- Taslağın linki, yayınlanana kadar yetkisiz kişiye açılmaz.
- Etkinlik sonradan herkese açık yapılırsa link normal sayfaya yönlendirir. Yönlendirme geçicidir, tarayıcı onu saklamaz. Yeniden linkli yapılırsa normal adres hemen kapanır, etkinlik listeden çıkar ve aynı link yine çalışır.
- İptal edilen linkli etkinlik, linkinden "İptal edildi" diye açılır.

**Yetkili**
- Etkinliği normal adresinden yönetir, link orada durur. Linkin kendisini açarsa sayfayı herkesin gördüğü gibi görür ve yönetim sayfasına bir link bulur.
- "Linki kopyala"ya basınca "Kopyalandı" yazar. Kopyalama çalışmazsa link seçili olarak durur ve elle kopyalanabilir.
- "Linki yenile" onay sorar ve eski linkin hemen çalışmayacağını yazar. Satır kilidi ve sürüm kontrolüyle çalışır.
- Link, etkinlik bitene ya da iptal edilene kadar yenilenebilir. İptalden sonra yenilenmez, linki bilenler iptali görebilsin.
- Kulüp sayfasında linkli etkinliğin afişinde "Yalnızca linkle" yazar.

- [x] Test: formda iki seçenek açıklamalarıyla görünür; varsayılan herkese açıktır; listede olmayan değer reddedilir.
- [x] Test: linkli etkinlik listede yoktur, normal adresinden açılmaz.
- [x] Test: yetkisiz kişi linkli etkinliğin normal adresiyle olmayan adres arasında sayfada, sekme başlığında ve link önizlemesinde fark görmez; kod hiçbir yetkisiz yanıtta geçmez.
- [x] Test: kod en az 128 bittir, her etkinlikte farklıdır ve etkinliğin kimliğini ya da adını içermez.
- [x] Test: taslağın linki yetkisiz kişiye olmayan linkle aynı yanıtı verir, yayınlanınca açılır.
- [x] Test: herkese açık yapılınca link normal sayfaya yönlendirir; yeniden linkli yapılınca normal adres ve liste hemen kapanır.
- [x] Test: iptal edilen linkli etkinlik linkinden "İptal edildi" diye açılır.
- [x] Test: "Kopyalandı" yazar ve panodaki link açılır; kopyalama çalışmazsa link seçilidir.
- [x] Test: link yenileme onay sorar, vazgeçilirse link değişmez.
- [x] Test: link yenilenince eskisi "bulunamadı" verir.
- [x] Test: linki yalnızca kulübün yetkilisi yeniler; başkası istekle de yenileyemez.
- [x] Test: aynı anda gelen iki yenilemeden ve yenileme ile iptalden yalnızca biri yapılır; eski sayfadan yenilenmez.
- [x] Test: sayfa `noindex` taşır ve `Referrer-Policy` doğrudur.
- [x] Test: kulüp sayfasında linkli etkinliğin afişinde "Yalnızca linkle" yazar.
- [x] Kanıt: form, yetkilinin sayfası, linkli sayfa ve kulüp sayfasının telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: linki gizli sekmede açar, yeniler ve eskisini denersin.

"Mevcut biletler geçerli kalır" testi, bilet geldiğinde 3.2'de yazılır.

#### 2.4 Yayından kaldırma

**Yönetici**
- Yönetici sayfasında (`/yonetici`) kulüplerin altında bütün kulüplerin yayınlanmış etkinlikleri listelenir: linkli, iptal edilmiş ve bitmiş olanlar dahil. Taslaklar ve kaldırılmış olanlar görünmez.
- Etkinliğin bilgileri `/yonetici/etkinlik/[id]` adresinde salt okunurdur ve oradan kaldırılır. Düzenleme yoktur. Linkli etkinliğin kodu yöneticiye gösterilmez, yalnızca linkli olduğu yazar.
- Kaldırma onay sorar ve geri alınamayacağını yazar. Kimin ne zaman kaldırdığı veritabanına kaydedilir (`removed_by`, `removed_at`), sitede gösterilmez.

**Kaldırılan etkinlik**
- Listede, normal adresinde ve linkinde olmayan adresle aynı yanıtı verir. Sekme başlığı ve link önizlemesi de buna dahildir. Kulübün yetkilisi de aynı yanıtı alır.
- Kulüp sayfasında ayrı bir grupta adı ve "Yönetici tarafından kaldırıldı" yazısı kalır. Açılamaz.
- Düzenleme, yayınlama, iptal, silme ve link yenileme istekle de yapılamaz.

**Yetki ve kilit**
- Yöneticilik hem sayfada hem işlemin içinde, sunucuda kontrol edilir. Yönetici olmayan "bulunamadı" görür.
- Kaldırma önceki adımlardaki satır kilidini kullanır ama sürüme bakmaz. Baksaydı, o sırada kaydedilen bir düzenleme kaldırmayı durdururdu.

- [x] Test: yönetici sayfasında bütün kulüplerin yayınlanmış etkinlikleri görünür: linkli, iptal edilmiş ve bitmiş olanlar dahil; taslaklar görünmez.
- [x] Test: yönetici etkinliğin bilgilerini salt okunur görür; linkli etkinliğin kodu yöneticiye giden hiçbir yanıtta yoktur; taslağın yönetici adresi olmayan adresle aynı yanıtı verir.
- [x] Test: yalnızca yönetici kaldırabilir; kulüp yetkilisi, öğrenci ve ziyaretçi istekle de kaldıramaz; yöneticiliği geri alınan kişi açık sayfasından kaldıramaz.
- [x] Test: yönetici başkasının etkinliğini düzenleyemez.
- [x] Test: kaldırma onay sorar ve geri alınamayacağını yazar, vazgeçilirse bir şey değişmez; kimin ne zaman kaldırdığı kaydedilir, ikinci kaldırma bunu değiştirmez.
- [x] Test: kaldırılan etkinlik listede, normal adresinde ve linkinde açılmaz; sayfada, sekme başlığında ve link önizlemesinde olmayan adresten ayırt edilemez, kulübün yetkilisi için de.
- [x] Test: kulüp sayfasında adı ve "Yönetici tarafından kaldırıldı" yazısı kalır, linki ve düğmesi yoktur.
- [x] Test: kaldırılan etkinlik istekle de düzenlenemez, iptal edilemez, silinemez ve linki yenilenemez.
- [x] Test: aynı anda gelen kaldırma ve düzenlemede etkinlik, hangisi önce işlenirse işlensin kaldırılmış kalır; iptal ve link yenilemede de öyle.
- [x] Kanıt: yönetici sayfası, etkinliğin yönetici sayfası, onay penceresi ve kulüp sayfasının telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: bir etkinliği kaldırır, adresini gizli sekmede denersin.

Bilet sahibinin göreceği yazı 3.2'de, kaldırılan etkinliğin biletinin okutulmaması 4.1'de test edilir.

### Aşama 3: Kayıt ve bilet

#### 3.1 Kayıt ve kontenjan
> Başlarken: `/effort high`. Bitince: commit, sonra yeni oturumda `/code-review`.

**Kayıt**
- Etkinlik satırı kilitlenir. Etkinlik dolu mu, başladı mı, hâlâ açık mı soruları kilit alındıktan sonra sorulur.
- Dolu sayısı iptal edilmemiş biletlerden sayılır, ayrı bir sayaç tutulmaz.
- Kişinin bir etkinlikte iptal edilmemiş en fazla bir bileti olmasını veritabanı da korur.
- Biletteki ad, yer ve saatler kayıt anında saklanır. 3.3'teki uyarı buna dayanır.
- Linkli etkinliğe yalnızca geçerli linkten kaydolunur. Eski linki ya da yalnızca etkinliğin kimliğini bilen kişi istekle de kaydolamaz. Kulübün yetkilisi de kendi sayfasından, linkin koduyla kaydolur.
- Kayıt, etkinliğin sürümünü artırmaz. Artırsaydı her kayıtta yetkilinin açık düzenleme formu "başka yerde değiştirilmiş" derdi.

**Ekran**
- Girişsiz kişi "Kaydol"a basınca giriş ve ad onayından sonra aynı etkinliğe döner. Kendiliğinden kaydolmaz: önce biletin hangi adla kesileceğini görür, düğmeye yeniden basar.
- Kaydolan kişi düğme yerine kaydını ve biletteki adını görür. Bilet sayfası 3.2'de gelir, o zamana kadar yerine link ya da düğme konmaz.
- Listede ve etkinlik sayfasında "12 yer kaldı" ya da "Doldu" yazar. Başlayan etkinlikte bunun yerine "Başladı" yazar. Liste, yerleri etkinlik başına ayrı sorgu atmadan sayar.
- Listenin büyük afişindeki "Kaydol" etkinliğin sayfasına götürür, kayıt orada yapılır.
- Yetkili kulüp sayfasında yalnızca "38 / 50 kişi kayıtlı" yazısını görür, adları görmez.

**Dokümanlar**
- `docs/ogrendiklerim.md` açılır; son yer yarışı ve yetki kontrolü kısa ve basit anlatılır.
- Yarışı gösteren tıklanabilir HTML sayfası `docs/` içine konur, siteye eklenmez. "Kilitsiz" ve "Kilitli" düğmeleri, 1 yer varken ne olduğunu adım adım gösterir.

- [x] Test: 1 yer kalmışken aynı anda ve ayrı bağlantılardan gelen 20 farklı kişiden yalnızca biri kaydolur.
- [x] Kanıt: satır kilidi geçici olarak kaldırılınca bu test kalır, geri konunca geçer.
- [x] Test: aynı kişinin aynı anda gelen iki isteği tek bilet üretir; ikinci bileti veritabanı da kabul etmez.
- [x] Test: son yere kayıt ve kontenjan düşürme aynı anda gelince yalnızca önce işlenen yapılır.
- [x] Test: istek kilidi beklerken etkinlik başlar, iptal edilir, kaldırılır, dolar ya da linki yenilenirse kayıt yapılmaz.
- [x] Test: taslak, iptal edilmiş, kaldırılmış, başlamış ya da dolu etkinliğe kaydolunamaz.
- [x] Test: linkli etkinliğe eski kodla ya da yalnızca kimlikle istekle de kaydolunamaz.
- [x] Test: kontenjan kayıtlı sayının altına düşürülemez; kayıt, açık düzenleme formunu bozmaz.
- [x] Test: bilet kayıt anındaki adı, yeri ve saatleri saklar.
- [x] Test: ad başka sekmede değişince eski sekmeden bilet kesilmez, ikinci basışta yeni adla kesilir; istekle uydurma ad gönderilince ya da ad hiç gelmeyince bilet kesilmez.
- [x] Test: giriş ve ad onayından sonra aynı etkinliğe dönülür; linkin kodu Google'a gitmez.
- [x] Test: kaydolan kişi biletteki adını görür; liste kalan yerleri tek sorguyla sayar.
- [x] Test: yetkiliye giden yanıtlarda kayıtlı sayısı vardır, kaydolanların adı ve e-postası yoktur.
- [x] Kanıt: liste, etkinlik sayfası (kayıttan önce, sonra ve doluyken) ve kulüp sayfasının telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: 1 kişilik etkinliği doldurur, ikinci hesapla "doldu" yazısını görürsün; HTML sayfasını denersin.

#### 3.2 QR bilet

**Kodlar**
- QR token'ı ve kısa kod kayıt sırasında sunucuda, güvenli rastgele üretilir. Token 160 bittir. Kısa kod başka bir biletle çakışırsa kayıt hata vermez, yeni kod denenir.
- 3.1'den beri kesilmiş biletlere de kodlar migration'da, veritabanının güvenli rastgele üretecinden verilir. Migration bitip yeni sürüm açılana kadar eski sürüm kayıt almaya devam eder: bilmediği alanları veritabanı doldurur.

**Bilet sayfası** (`/bilet/[id]`)
- Görseldeki bilet ekranına benzer: üstte afiş, beyaz zeminde büyük QR, kısa kod, ad ve paylaşmama uyarısı. "Kodu yenile" ve "Kaydı iptal et" 3.3'te gelir, o zamana kadar yerlerine düğme konmaz.
- Yalnızca sahibi açar. Kulüp yetkilisi ve yönetici dahil herkes, olmayan biletle aynı yanıtı alır. Girişsiz kişi iki durumda da girişe gider ve sonra aynı adrese döner.
- `noindex` taşır, adresi başka siteye iletilmez.
- Yer ve saat etkinliğin güncel halidir. Değişiklik uyarısı 3.3'te gelir.
- İptal edilen, biten ve kaldırılan etkinliğin biletinde QR ve kısa kod yerine durumu yazar. Kaldırılanın başlığı, yeri ve afişi de görünmez.
- Linkli etkinliğin kodu bilette yer almaz.

**Biletlerim** (`/biletlerim`)
- Yaklaşan ve geçmiş biletler ayrı durur, ayrım bitiş saatine göredir. İptal edilen ya da kaldırılan etkinliğin bileti, saati geçene kadar durumuyla birlikte "Yaklaşan"da kalır: kişi günü gelmeden haberi olsun.
- Ana sayfada ve Biletlerim'de görseldeki "Etkinlikler / Biletlerim" menüsü vardır: telefonda ekranın altında, bilgisayarda üstte.
- Etkinlik sayfasındaki yeşil kutuda "Bileti aç" düğmesi vardır.

**Doküman**
- `docs/ogrendiklerim.md` dosyasına QR bilet notu eklenir.

- [x] Test: sahibi olmayan herkes (öğrenci, kulüp yetkilisi, yönetici, ziyaretçi) var olan ve olmayan bilet adresinde aynı yanıtı alır; ekranda "bulunamadı" yazar.
- [x] Test: ekranda çizilen QR okununca içinden yalnızca doğru token çıkar; sayfa dışarıya istek göndermez.
- [x] Test: token en az 128 bittir; kısa kodda karışan karakter yoktur; kısa kod çakışınca kayıt hata vermez, yeni kod denenir.
- [x] Test: migration eski biletlere kod verir; migration sürerken eski sürümden gelen kayıt hata almaz ve kod alır.
- [x] Test: token ve kısa kod, sahibinin bilet sayfası dışında hiçbir yanıtta yoktur.
- [x] Test: ad değişince mevcut bilet değişmez; etkinlik linki yenilenince bilet geçerli kalır; linkin kodu bilette görünmez.
- [x] Test: yer ve saat değişince bilette güncel hali yazar.
- [x] Test: iptal edilen ve biten etkinliğin biletinde QR yerine durumu yazar.
- [x] Test: kaldırılan etkinliğin biletinde başlık görünmez, yerine "Bu etkinlik yönetici tarafından kaldırıldı" yazar.
- [x] Test: bilet sayfası `noindex` taşır, adresi başka siteye gitmez.
- [x] Test: yaklaşan ve geçmiş biletler ayrıdır; menüden Biletlerim'e, yeşil kutudan bilete gidilir.
- [x] Kanıt: bilet sayfası, Biletlerim ve ana sayfanın telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: biletini telefonda açarsın.

#### 3.3 Bilet iptali, kod yenileme, değişiklik uyarısı

**Ortak**
- "Kodu yenile" ve "Kaydı iptal et" düğmeleri bilet sayfasının altında, görseldeki gibi yan yanadır. İkisi de onay sorar, vazgeçilirse bir şey değişmez.
- İkisini de yalnızca bilet sahibi yapar. Yetkili ve yönetici dahil başkası, istekle denese de olmayan biletle aynı yanıtı alır.
- İkisi de "Aynı anda gelen istekler" bölümündeki sırayı izler: önce etkinlik satırı, sonra bilet kilitlenir, kurallar kilitten sonra kontrol edilir.
- Kullanılmış bilette ikisi de reddedilir. İşlem yapılamıyorsa düğme görünmez, eski sayfadan basılırsa nedeni pencerede yazar.

**Kaydı iptal et**
- Onay penceresi, etkinlik dolarsa yerini geri alamayabileceğini yazar. Linkli etkinlikte yeniden kaydolmak için linkin gerektiğini de yazar.
- Etkinliğin başlayıp başlamadığına biletteki eski saatle değil, güncel saatle bakılır.
- İptal, etkinliğin sürümünü artırmaz. Yetkilinin açık düzenleme formu bozulmaz.

**Kodu yenile**
- Yeni kısa kod başka bir biletle çakışırsa yenileme hata vermez, yeni kod denenir. Güncellemede çakışma transaction'ı bozduğu için her deneme bir kayıt noktasında (savepoint) yapılır.
- Bilet başka sekmede ya da cihazda açık kaldıysa kişi sayfaya dönünce güncel hali yüklenir. Bilet değişmediyse ekran yeniden çizilmez. O an internet yoksa ekrandaki QR kaybolmaz, internet gelince güncellenir.

**Değişiklik uyarısı**
- Bilette eski ve yeni bilgi yan yana yazar, yalnızca değişen gösterilir (yer, başlangıç, bitiş). Biletlerim'de ve biletin afişinde küçük bir "Değişti" etiketi olur, çünkü e-posta bildirimi yoktur.
- Yer ya da saat eski haline dönerse uyarı kalkar.
- Biten, iptal edilen ve kaldırılan etkinlikte uyarı çıkmaz. Kaldırılanın eski yeri de görünmez.

**GitHub testi**
- Süre sınırı 20 dakikadır. Tarayıcı testleri 4 işçiyle çalışır: sürenin çoğu Amerika'daki GitHub bilgisayarı ile Frankfurt'taki veritabanı arasındaki yolda beklemektir.

- [x] Test: iptal edilen yer açılır; başlayan etkinlikte iptal yapılamaz, güncel saate bakılır.
- [x] Test: dolu etkinlikte biri iptal ederken birkaç kişi aynı anda kaydolursa kontenjan aşılmaz.
- [x] Test: iptal edip yeniden kaydolan yeni bilet ve yeni kodlar alır, eski kodlar geçersiz kalır.
- [x] Test: yenilemede iki kod da değişir ve eskileri bulunamaz; kısa kod çakışınca yenileme hata vermez.
- [x] Test: kullanılmış ya da iptal edilmiş bilette ve bitmiş, iptal edilmiş ya da kaldırılmış etkinlikte iptal ve yenileme reddedilir.
- [x] Test: istek kilidi beklerken etkinlik başlar, biter, iptal edilir, kaldırılır ya da bilet okutulursa güncel hale bakılır.
- [x] Test: iptal ve yenileme onay sorar, vazgeçilirse bir şey değişmez; iptal penceresi uyarıları yazar.
- [x] Test: işlem yapılamıyorsa düğme görünmez, eski sayfadan basılınca nedeni yazar.
- [x] Test: sahibi olmayan herkes, iptal ve yenileme isteğinde olmayan biletle aynı yanıtı alır.
- [x] Test: sayfaya dönünce bilet güncellenir; internet yokken QR ekranda kalır.
- [x] Test: yer ya da saat değişince yalnızca değişen bilgi, eskisi ve yenisiyle yazar; listede "Değişti" etiketi çıkar; değişiklikten sonra kaydolan uyarı görmez.
- [x] Test: bilgi eski haline dönünce uyarı kalkar; biten, iptal edilen ve kaldırılan etkinlikte uyarı ve kaldırılanın eski yeri görünmez.
- [x] Kanıt: bilet sayfası, iki onay penceresi, uyarı ve Biletlerim'in telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: kodu yeniler, etkinliğin saatini değiştirip bilette uyarıyı görürsün.

### Aşama 4: Kapı

#### 4.1 Kodla giriş ve katılımcı listesi
> Başlarken: `/effort high`. Bitince: commit, sonra yeni oturumda `/code-review`.

**Okutma işlemi** (`POST /api/okut`)
- QR token'ını ve kısa kodu kabul eder, 4.2'de kamera aynı işlemi kullanır. Kısa kod küçük harfle, boşluklu ya da tireli yazılsa da çalışır.
- Önce etkinlik, sonra bilet kilitlenir. Yetki, saat ve bilet durumu kilitten sonra kontrol edilir. Yetkisi alınan kişi açık kalmış sayfadan da okutamaz.
- Ne zaman ve kimin okuttuğu kaydedilir (`used_at`, `used_by`).
- Başka etkinliğin biletinde kişinin adı ve hangi etkinlik olduğu sunucudan hiç gönderilmez.
- Bilet kodu adrese ve loglara yazılmaz.
- Okutma etkinliğin sürümünü artırmaz, açık düzenleme formu bozulmaz.
- Sunucu işlemi (Server Action) değil ayrı bir adrestir. Next sunucu işlemlerini sıraya koyar: biri cevapsız kalırsa sonraki bilet de beklerdi. Site güncellenince açık kalmış sayfanın sunucu işlemi de tanınmaz olurdu.

**"Bilet okut" sayfası** (`/etkinlik/[id]/okut`)
- Telefonda tek elle kullanılır: büyük kod alanı, büyük sonuç. Sonuç gelince kod alanı gider, "Sıradaki"ye basınca boş ve yazmaya hazır gelir.
- Afiş renkleri kullanılmaz. Her sonuçta renk, simge ve yazı birlikte olur.
- 10 saniyede cevap gelmezse ya da gelen cevap tanınmazsa gri "Bağlantı yok, bilet kontrol edilemedi" çıkar. "Yeniden dene" aynı kodu gönderir. Geç gelen cevap ekranı değiştirmez.
- Kodu gönderirken düğmeye iki kez basılırsa tek istek gider, yoksa geçerli bilet "zaten kullanıldı" görünürdü.
- Okutma henüz açılmadıysa ne zaman açılacağı, bittiyse ya da etkinlik iptal edildiyse nedeni yazar. Sayfa açıkken kapanırsa nedeni sonraki okutmada yazar.
- Sayfadan çıkınca ekrandaki sonuç ve yazılıp gönderilmemiş kod silinir. Next ve tarayıcı çıkılan sayfayı saklar, silinmezse görevli dönünce eski "Geçerli"yi sıradaki biletin sonucu sanardı. Linkle de tarayıcının geri ve ileri tuşlarıyla da dönülse boş ve yazmaya hazır alan gelir, eski sonuç bir an bile görünmez, sayaç güncellenir.
- Cevap beklenirken çıkılırsa istek bırakılır, geç gelen cevap ekrana çıkmaz. Sunucu o bileti okutmuş olabilir: yeniden okutulunca "zaten kullanıldı" ve kaç saniye önce olduğu yazar.
- Telefon kilitlenip açılınca ya da başka uygulamaya geçip dönünce sonuç ekranda kalır, görevli sayfadan çıkmamıştır.

**Saat kilidi**
- İlk okutmadan sonra düzenleme formunda saatler kapalı görünür ve nedeni yazar. Diğer bilgiler başlangıca kadar değiştirilebilir.
- Form açıkken ilk bilet okutulursa ve saat değiştirildiyse kaydedilmez: saatler eski haline döner ve kapanır, diğer yazılanlar kalır. Saat değişmediyse kayıt normal yapılır.

**Katılımcı listesi** (`/etkinlik/[id]/katilimcilar`)
- Ad, girip girmediği ve giriş saati yazar. Türkçe alfabe sırasındadır, iptal edilen biletler görünmez.
- E-posta, token ve kısa kod sayfaya hiç gönderilmez.
- Yalnızca o kulübün yetkilisi açar. Yönetici dahil başkası "bulunamadı" görür. Etkinlik bitince ya da iptal edilince de açılır, kaldırılınca açılmaz.

**Doküman**
- `docs/ogrendiklerim.md` dosyasına "Aynı bilet iki kapıda aynı anda okutulursa ne olur?" notu eklenir.
- Gizlilik sayfasına giriş saati, okutan yetkilinin kaydı ve katılımcı listesini kimin gördüğü eklenir.

- [x] Test: aynı anda iki okutmadan yalnızca biri "geçerli" olur.
- [x] Test: okutma ve kod yenileme aynı anda gelince yalnızca biri kabul edilir.
- [x] Test: okutma ve bilet iptali aynı anda gelince yalnızca biri kabul edilir.
- [x] Test: istek kilidi beklerken yetki alınır, etkinlik biter, iptal edilir ya da kaldırılırsa okutma yapılmaz.
- [x] Test: token da kısa kod da kabul edilir; kısa kod küçük harfle, boşluklu ve tireli çalışır.
- [x] Test: okutmanın saati ve okutan kişi kaydedilir; ikinci okutma bunları değiştirmez.
- [x] Test: başka etkinliğin biletinde ad ve etkinlik cevapta yoktur; bilet kodu adreste ve hata metninde yoktur.
- [x] Kanıt: bilet okutulurken sunucunun çıktısında bilet kodu yoktur.
- [x] Test: her sonuçta renk, simge ve yazı vardır; "Sıradaki" boş ve yazmaya hazır alan getirir; çift basış tek istek gönderir.
- [x] Test: kopan, cevapsız kalan ve bozuk cevapta gri sonuç çıkar, sonraki bilet beklemeden okutulur; yeniden denenince "zaten kullanıldı" ve ad yazar.
- [x] Test: sayaçta kayıtlı kişi sayısı yazar ve başka görevlinin okuttukları da yansır.
- [x] Test: okutma kapalıyken ne zaman açılacağı ya da neden kapalı olduğu yazar.
- [x] Test: her sonuçtan (yeşil, sarı, kırmızı, gri, "Okutma kapalı") ya da yarım yazılmış koddan sonra sayfadan çıkıp linkle, geri ve ileri tuşlarıyla dönünce boş ve hazır alan ve güncel sayaç gelir; eski sonuç hiçbir karede görünmez.
- [x] Test: cevap beklenirken çıkılırsa istek bırakılır, dönünce düğme takılı kalmaz ve geç gelen cevap çıkmaz.
- [x] Test: telefon kilitlenip açılınca ya da başka uygulamadan dönünce sonuç kalır; tarayıcı sayfayı başka siteye geçilirken saklarsa sonuç önce silinir.
- [x] Test: okutma kapalıyken açılan sayfaya, okutma açıldıktan sonra geri tuşuyla dönülünce kod alanı gelir.
- [x] Test: form açıkken ilk bilet okutulursa yazılanlar kaybolmaz, saat değiştirilemez, kalanı kaydedilir.
- [x] Test: ilk okutma ve saat değişikliği aynı anda gelince yalnızca biri kabul edilir.
- [x] Test: başka etkinliğin bileti kullanılmış sayılmaz; iptal edilmiş ve geçersiz kod doğru sonucu verir.
- [x] Test: yetkisiz kişi okutamaz; 2 saatten erken ve bitişten sonra okutulamaz.
- [x] Test: kaldırılan etkinliğin bileti okutulamaz; okutma ve kaldırma aynı anda gelince de etkinlik kaldırılmış kalır.
- [x] Test: kullanılmış bilet iptal edilemez ve kodu yenilenemez; ilk okutmadan sonra saat kilitlidir.
- [x] Test: katılımcı listesi e-posta, token ve kısa kod içermez; başka kulübe, yöneticiye ve öğrenciye açılmaz.
- [x] Test: liste Türkçe alfabe sırasındadır, iptal edilen bileti göstermez; biten ve iptal edilen etkinlikte açılır, kaldırılanda açılmaz.
- [x] Kanıt: "Bilet okut" sayfası ve bütün sonuçları, katılımcı listesi ve saatleri kilitli formun telefon ve bilgisayar boyunda ekran görüntüleri.
- [x] Sen: aynı kodu iki kez girer, "zaten kullanıldı" ve geçen süreyi görürsün.

#### 4.2 Kamera ve `test` adresi

**Kamera** ("Bilet okut" sayfası)
- Sayfa açılınca arka kamera çalışır. "Kodu elle yaz" hep bir dokunuş uzaktadır, kod alanından da "Kamerayla okut" ile dönülür.
- İzin verilmezse, kamera yoksa ya da açılamazsa doğrudan kod alanı gelir ve nedeni kısaca yazar.
- iPhone Safari ve Android Chrome'da çalışır. QR'ı okuyan paket (`jsqr`) sayfanın kendi dosyalarının içindedir, dış adresten bir şey yüklenmez.
- Görüntü telefondan çıkmaz ve kaydedilmez, gizlilik sayfası bunu yazar. Sunucuya yalnızca biletin token'ı gider.
- 4.1'deki `/api/okut` ve sonuç ekranları aynen kullanılır.
- Sonuç ekrandayken yeni QR okunmaz. "Sıradaki"den sonra aynı QR, 1,5 saniye kadrajdan çıkmadan yeniden okunmaz. O sırada ekranda "Bu QR az önce denendi" yazar.
- Bilet olmayan QR "Geçersiz" verir. İçindeki link açılmaz, içindeki yazı sunucuya da gönderilmez.
- Sayfadan çıkınca kamera gerçekten kapanır (Next çıkılan sayfayı gizleyip saklasa da), telefon kilitlenince de kapanır. Dönünce ve kilit açılınca kendiliğinden yeniden açılır.

**`test` adresi**
- Kalıcı `test` branch'inin sabit Vercel adresidir, Google'da geliştirme istemcisine tanıtılır. `main`'e merge edilmez.
- Giriş ayarları Vercel'de yalnızca bu branch'e verilir, diğer önizlemelerde giriş kapalı kalır. Derlemedeki kontrol, ayar eksikse, adres branch'in adresi değilse ya da ayar başka bir önizlemede de varsa derlemeyi durdurur.
- Geliştirme veritabanını kullanır. Yayının veritabanı, Google gizli anahtarı ve Better Auth anahtarı burada kullanılmaz.
- Bütün önizlemeler gibi `noindex` taşır.
- Yeni bir adımın oraya nasıl gönderileceği [README](README.md)'dedir. GitHub testi bu branch'te çalışmaz, aynı commit kendi branch'inde test edilir.

- [ ] Test: bağlantı yokken "geçerli" sonucu çıkmaz, kamerayla okutulunca da.
- [ ] Test: kamera izni yokken, kamera bulunamayınca ve açılamayınca kod alanı ve nedeni görünür.
- [ ] Test: sahte kameraya bilet sayfasındaki gerçek QR gösterilir, baştan sona okunur ve "Geçerli" çıkar; dışarıya istek gitmez.
- [ ] Test: "Sıradaki"ye basmadan yeni okutma yapılmaz; aynı QR kadrajdan çıkmadan yeniden okunmaz, çıkıp dönünce okunur.
- [ ] Test: bilet olmayan QR "Geçersiz" verir, içindeki link açılmaz ve sunucuya gitmez.
- [ ] Test: sayfadan çıkınca ve telefon kilitlenince kamera kapanır, dönünce kendiliğinden açılır; izin penceresi açıkken çıkılırsa da açık kalmaz.
- [ ] Test: "Kodu elle yaz" tek dokunuşla hazır alan getirir ve kamerayı kapatır.
- [ ] Test: giriş ayarları önizlemelerden yalnızca `test` branch'inde kabul edilir; eksik ayar ve yayının adresi derlemeyi durdurur; önizleme `noindex` taşır.
- [ ] Kanıt: kamera ekranının ve kamerasız kod alanının telefon ve bilgisayar boyunda ekran görüntüleri.
- [ ] Kanıt: `test` adresinin derlemesi geçer, `noindex` taşır.
- [ ] Sen: telefonla `test` adresinden QR okutur, sonra uçak modunda, telefonu kilitleyip açarak ve kamera iznini reddederek denersin.

### Aşama 5: Demo

5.1 ve 5.2 bilgisayarda ve `test` adresinde denenir. Demo, 5.3 bitene kadar yayında kapalıdır.

#### 5.1 Demo hesabı ve ayrımı
> Başlarken: `/effort high`. Bitince: commit, sonra yeni oturumda `/code-review`.

- [ ] Test: demo hesabı gerçek etkinliğe kaydolamaz ve nedenini görür.
- [ ] Test: Google hesabı demo etkinliğine kaydolamaz ve nedenini görür.
- [ ] Test: öğrenci görünümündeki demo hesabı kulüp işlemi yapamaz; gerçek kulüpte hiçbir yetkisi yoktur.
- [ ] Test: aynı IP'den saatteki 21. hesap reddedilir.
- [ ] Test: demo ayarı hiç yapılmamışsa kapalıdır; kapalıyken yeni hesap açılamaz ve mevcut demo hesabı işlem yapamaz.
- [ ] Sen: `test` adresinde iki görünüm arasında geçer, demoyu kapatıp açarsın.

#### 5.2 Örnek etkinlikler ve gizli link
- [ ] Test: kullanıcının demo etkinliği hiçbir listede ve başkasının kulüp panelinde görünmez.
- [ ] Test: örnek etkinlikler değiştirilemez; tarihleri ileri alınınca bilette uyarı çıkmaz.
- [ ] Test: 4. aktif etkinlik reddedilir; demo linkinden giren kişi aynı linke döner.
- [ ] Sen: `test` adresinde etkinlik açar, linke başka bir tarayıcıda ikinci demo hesabıyla girer ve biletini okutursun.

#### 5.3 Temizlik
Önce elle çalışan komut yazılır, sonra Vercel'in günlük zamanlayıcısına bağlanır (ücretsiz planda günde bir kez). Gizlilik sayfasındaki süreler buna göre güncellenir.

- [ ] Test: yalnızca süresi dolan veri silinir, süresi dolmayan kalır.
- [ ] Test: 6 aylık biletlerde ad ve hesap bağı silinir, katılım sayısı değişmez.
- [ ] Test: anahtarsız istek reddedilir; komut iki kez çalışınca sorun çıkmaz.
- [ ] Sen: yayında ilk otomatik çalışmayı görür, sonra demoyu yayında açarsın.

Demo yayında açılınca arkadaşlarla geniş test başlar.

### Aşama 6: Sunum

#### 6.1 Gizlilik sayfasının son hali, README, hız
**Hedef:** Etkinlik listesi telefonda 2 saniyenin altında açılır. Neon 5 dakika kullanılmayınca uyuduğu için ölçüm hem normalde hem uyku sonrasında yapılır. Gerekirse liste kısa süre önbellekte tutulur; kayıtta kalan yer her zaman veritabanından kontrol edilir.

- [ ] Test: bütün testler geçer.
- [ ] Kanıt: telefonda ölçülen iki süre de 2 saniyenin altındadır.
- [ ] README: canlı adres, demo anlatımı, ekran görüntüleri, son yer yarışı, bilinen eksikler.
- [ ] Sen: README'deki adımları izleyip demoyu baştan sona denersin.

#### 6.2 Arkadaş testinden gelen düzeltmeler
- [ ] Test: düzeltilen her hata için onu yakalayan bir test vardır.
- [ ] Sen: etkinlik açmaktan bilet okutmaya kadar bütün akışı yayında denersin.

---

## Sonra

- E-posta bildirimi (iptal, saat değişikliği)
- Yedek liste
- Kulüp onaylı kayıt
- Kulüp başvurusu ve onayı
- Kapı görevlisi rolü
- Okutunca adı gör, sonra "İçeri al / Reddet"
- Katılımcı çıkarma
- Gelmeyenlere yaptırım
- `.edu.tr` kısıtı
- Etkinlik görseli yükleme
- Link paylaşılınca önizlemede etkinliğin afişi görünsün
- "Hesabımı sil" düğmesi
- Kulüp silme
- "Bildir" düğmesi ve otomatik kelime filtresi
