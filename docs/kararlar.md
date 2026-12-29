# Önemli kararlar ve nedenleri

Kuralların tamamı [SPEC.md](../SPEC.md) dosyasındadır. Burada yalnızca neden öyle seçildikleri yazar.
Bir karar değişirse eskisi silinmez, altına tarih ve yeni neden eklenir.

## Ürün

**Yayında, küçük bir MVP (tam ürün değil).**
Az özelliğin sağlam çalışması, çok özelliğin yarım kalmasından iyidir.

**Google ile giriş (e-posta ve şifre değil).**
Şifre saklamak en riskli iş, onu Google'a bırakıyoruz. `.edu.tr` şartı koymadık, çünkü başka okuldan ya da mezun olanlar giremezdi.

**Onaylanan ad, Google'daki addan ayrı tutulur.**
Google'daki ad takma ad olabilir, kapıda ise kimlikle karşılaştırılacak ad gerekir. Ayrı alan boşsa kişi adını henüz onaylamamıştır, bu yüzden onaydan önce açılmış hesaplar da kendiliğinden onaya düşer.

**Kulübü yönetici açar (herkes değil).**
Herkes açabilseydi sahte kulüpler çıkardı. Başvuru ve onay akışı ise ilk sürüm için fazla iş.

**Yetki kulübe bağlıdır (siteye değil).**
Bir kişi bir kulübün yetkilisiyken başka kulüpte sıradan öğrenci olabilir.

**Yönetici olmayan "bulunamadı" görür ("yetkin yok" değil).**
Sayfanın varlığını söylemeye gerek yok. Bedeli: oturumu biten yönetici de giriş sayfası yerine "bulunamadı" görür.

**"Bulunamadı" diyen yönetici ve taslak sayfalarının HTTP kodu 404 değil 200'dür.**
Next, bu projedeki ayarla (`cacheComponents`) sayfanın hazır dış kısmını hemen gönderir, kişiye bağlı kısmını sonra ekler. HTTP kodu ilk parçayla birlikte gider. Yetki ise ancak oturum okununca anlaşılır, o sırada kod çoktan 200 olarak gönderilmiştir.
Böyle bıraktık, çünkü güvenliği etkilemez: gizli bilgi hiç gönderilmez, kişi "Sayfa bulunamadı" yazısını görür ve sayfa arama motorlarına kapalıdır (`noindex`). 404 için yetkiyi sayfadan önce ayrı bir katmanda da kontrol etmek ya da bu ayarı kapatmak gerekirdi. İlki aynı kuralı iki yere yazdırır, ikincisi bütün sayfaların hemen gelen hazır kısmını kaybettirir. Kaydetme ve silme gibi işlem istekleri zaten 404 döner.

**Var olan ve olmayan taslak adresi, yetkisiz kişiye aynı yanıtı verir.**
Yanıtlar farklı olsaydı kişi adres deneyerek bir taslağın var olduğunu öğrenebilirdi. Kod "etkinlik var mı" ve "yetkin var mı" diye iki ayrı soru sormaz, tek soru sorar: "bu kişinin yönettiği böyle bir etkinlik var mı?"

**Kulüp adında `ı` ile `i` aynı sayılır.**
Türkçe küçültmede "IEEE" ile "ieee" iki ayrı ad olurdu. Bedeli: yalnızca bu harfle ayrılan iki kulüp açılamaz.

**Aynı kulüp adını veritabanı da engeller.**
Yalnızca kodda baksaydık, aynı anda gelen iki istek de "bu ad boş" görebilirdi.

**Etkinlikte sürüm numarası tutulur (düzenleyen kişi satırı kilitlemez).**
Form açıkken etkinliği kilitleseydik, sayfayı açık unutan biri herkesi bekletirdi. Bunun yerine form hangi sürümden başladığını söyler, sürüm değişmişse kayıt reddedilir. Bedeli: ikinci kişi değişikliğini güncel halin üzerinde yeniden yapar.

**Saat, dilimi yazılmadan gönderilir ve Türkiye saatine sunucuda çevrilir.**
Tarayıcı çevirseydi, saati başka ülkeye ayarlı bir bilgisayardan girilen etkinlik saatlerce kayardı. Kutudaki "19.00" herkes için Türkiye'de 19.00'dur.

**İptal ve yayınlama da sürüm numarasına bakar.**
Kişi, ekranda gördüğü hali onaylar. Arkadaşı o sırada saati değiştirdiyse onay artık başka bir etkinlik içindir. Bedeli: kişi güncel hali görüp bir kez daha basar.

**"Başladı mı" sorusu kilit alındıktan sonra sorulur.**
İşlem kilidi beklerken etkinlik başlayabilir. Saate önceden bakılsaydı başlamış etkinlik değiştirilebilirdi.

**Etkinlik listesi önbelleğe alınmaz.**
Yayınlanan ve iptal edilen etkinlik hemen görünmeli. Bedeli: her açılışta bir veritabanı sorgusu. Yavaş kalırsa 6.1'de kısa süreli önbelleğe bakılır.

**"Bu hafta" pazar gecesi biter (önümüzdeki 7 gün değil).**
Günlük konuşmadaki anlamı budur. Pazar günü bakan kişi yarınki etkinliği "Daha sonra" altında görür.

**Yayınlanan etkinlik silinmez, iptal edilir.**
Silinseydi öğrencinin bileti açıklama olmadan kaybolurdu.

**Yayından kaldırma, iptalden farklıdır.**
İptal edilen etkinliğin bilgisi görünmeye devam eder. Uygunsuz içerikte ise başlığın bile görünmemesi gerekir.

**Kaldırılan etkinlik kulübün yetkilisine de açılmaz.**
Yetkili kulüp sayfasında adını ve "Yönetici tarafından kaldırıldı" yazısını görür, ne olduğunu anlaması için bu yeter. Tek kural "kaldırılan hiç kimseye açılmaz" olunca unutulan bir adresten sızma riski de azalır.

**Kaldırma sürüm numarasına bakmaz (iptal ve yayınlama bakar).**
Baksaydı yetkili, etkinliği durmadan kaydederek kaldırılmasını engelleyebilirdi. Bedeli: yönetici, son anda değişen hali görmeden kaldırmış olabilir.

**Yönetici taslakları ve linkli etkinliğin kodunu görmez.**
Taslağı zaten yalnızca kulüp görür, kaldırılacak bir şey yoktur. Kaldırmak için koda da gerek yoktur, gösterilmeyen kod yanlışlıkla paylaşılamaz.

## Kontenjan ve bilet

**Yarışlar veritabanı kilidiyle çözülür (yalnızca uygulama kodunda kontrol edilmez).**
Vercel'de aynı anda birden fazla sunucu kopyası çalışabilir ve hepsi "1 yer var" görebilir. Ortak nokta veritabanıdır: etkinlik satırını kilitleyen ilk istek işini bitirir, ikincisi güncel sayıyı görür.

**Dolu yerler biletlerden sayılır (ayrı bir sayaç tutulmaz).**
Sayaç, bir yerde güncellenmesi unutulursa gerçek bilet sayısından farklı kalırdı. Bedeli: liste açılırken biletler sayılır, ama hepsi tek sorguda.

**Kayıt, etkinliğin sürüm numarasını artırmaz.**
Sürüm, etkinliğin bilgileri değişti mi sorusuna cevap verir. Her kayıtta artsaydı kayıtlar açıkken yetkili formu neredeyse hiç kaydedemezdi.

**Girişten dönen kişi kendiliğinden kaydolmaz.**
Bilet, onaylanan adla kesilir ve sonradan değişmez. Kişi önce bu adı görür, sonra düğmeye basar. Bedeli: bir dokunuş fazla.

**Bileti olan hesap ve etkinlik veritabanından doğrudan silinemez.**
Bilet hesapla birlikte silinseydi dolu sayısı sessizce azalırdı. Hesap silinirken önce biletteki ad ve hesap bağlantısı boşaltılır, yer dolu kalır.

**Kilit sırası hep aynıdır: önce etkinlik, sonra bilet.**
Farklı sırayla kilitleyen iki işlem birbirini sonsuza kadar bekleyebilir (deadlock).
Bedeli, bir etkinliğin işlemlerinin sıraya girmesidir. Kampüs ölçeğinde sorun değildir.

**WebSocket bağlantısı (`neon-ws`) kullanılır (`neon-http` değil).**
"Kilitle, kontrol et, yaz" tek bir transaction içinde, aynı bağlantıda yapılmalı. HTTP bağlantısı bu etkileşimli transaction'ı desteklemiyor.

**QR'da yalnızca rastgele token var.**
QR'ı herkes okuyabilir. İçine ad ya da e-posta koysaydık ekran görüntüsünden bilgi sızardı.

**QR bizim sunucumuzda çizilir (hazır bir QR sitesine çizdirilmez).**
O siteye token'ı göndermek gerekirdi, token'ı gören içeri girebilir. Çizim için küçük bir paket (`uqr`) kullanılır.

**Eski biletlerin kodunu veritabanı üretir, varsayılan olarak da kalır.**
Migration çalışırken eski sürüm hâlâ kayıt alıyor ve yeni alanları bilmiyor. Varsayılan olmasaydı o kayıtlar hata verirdi. Yeni sürüm kodları kendisi üretir.

**Başkasının biletinde yetkili ve yönetici de "bulunamadı" görür.**
Kodu gören, bilet sahibi yerine girebilir. Kapıda bilet okutulur, yetkilinin bilet sayfasına ihtiyacı yoktur.

**İptal edilen etkinliğin bileti, saati geçene kadar "Yaklaşan"da kalır.**
E-posta bildirimi yok. Hemen "Geçmiş"e insin istemedik, kişi iptali fark etmeyebilirdi.

**Bilet kayıt anındaki adı, yeri ve saati saklar.**
Ad değişikliğiyle bilet devredilemez. Yer ya da saat uyarısı için ayrı bir değişiklik geçmişi tutmak gerekmez.

**İptal edilen bilet yeniden kullanılmaz, yeniden kaydolana yeni bilet verilir.**
Eski bilet geri açılsaydı, iptalden önce paylaşılmış kod da yeniden çalışırdı.

**Kısa kod çakışması kayıtta ve yenilemede ayrı çözülür.**
Kayıtta veritabanına "çakışırsa yazma" denebilir. Güncellemede bu yoktur: hata çıkar ve bütün transaction kullanılmaz olur. Bu yüzden her deneme bir kayıt noktasında yapılır, hata olunca oraya dönülür ve kilitler durur.

**Geri dönünce bilet, Next'in `router.refresh()`'iyle yenilenmez.**
O, internet yokken tarayıcının hata sayfasını açar ve QR kaybolur. Bunun yerine sunucuya "bilet hâlâ bu mu?" diye sorulur. Cevap gelmezse ya da bilet aynıysa ekrana dokunulmaz. Bedeli: bilet sayfası her açılışta sunucuya bir kısa istek daha gönderir.

**Değişiklik uyarısı QR'ın altındadır, afişte yalnızca "Değişti" yazar.**
Uyarı üstte olsaydı kapıda QR'ı göstermek için sayfayı kaydırmak gerekirdi.

**İlk okutmadan sonra saat kilitlenir.**
Etkinlik haftaya alınsaydı içeri girmiş kişilerin bileti yeni tarihte "zaten kullanıldı" olurdu.

**"Geçerli" sonucu bileti hemen kullanır.**
Kapı hızlı akar ve kod basit kalır. Bedeli: görevli adın uyuşmadığını sonra görür. "İçeri al / Reddet" bu yüzden "Sonra" listesinde.

**Çevrimdışı okutma yok.**
Bağlantısız iki telefon aynı bileti kabul edebilirdi. Bağlantı yoksa "kontrol edilemedi" demek daha dürüst.

**Okutma ayrı bir adrestir (Server Action değil).**
Next sunucu işlemlerini sıraya koyar: biri cevapsız kalırsa sonraki bilet de beklerdi. Ayrı adreste cevapsız istek 10 saniyede bırakılır, sıradaki kişi beklemez.

**"Zaten kullanıldı" sonucunda ad da yazar.**
İnternet yavaşken "Geçerli" cevabı kaybolabilir. Görevli yeniden okutunca adı ancak burada görür.

**Tanınmayan her cevap "Bağlantı yok" sayılır.**
Kampüs Wi-Fi'ının giriş sayfası da isteğe cevap verebilir. Yalnızca bilinen sonuçlara güvenilir, gerisi "geçerli" sanılamaz.

**Sayaç kontenjanı değil kayıtlı kişi sayısını gösterir.**
Görevlinin merak ettiği daha kaç kişinin geleceğidir. 200 kişilik salona 50 kişi kaydolduysa 32 / 200 yanıltırdı.

**Katılımcı listesini yönetici açamaz.**
Yöneticinin kapıda işi yok. Adları ne kadar az kişi görürse o kadar iyi.

## Linkli etkinlik ve demo

**Linkli etkinlik ayrı, rastgele bir kod kullanır.**
Etkinliğin kendi numarasını kullansaydık link yenilenemezdi. Kod ayrı olduğu için yenilenince biletler etkilenmez.

**Yetkili etkinliği normal adresinden yönetir (linkinden değil).**
Kod böylece yalnızca paylaşılan linkte durur. Yönetirken adres çubuğunda görünen adres yanlışlıkla paylaşılırsa kimseye açılmaz.

**Linkli etkinliğe kayıt, etkinliğin numarasıyla değil linkin koduyla yapılır.**
Numara gizli sayılmaz. Kod istenince link yenilendiği anda eski linkle kayıt da biter. Yetkili için de kural aynıdır, onun sayfası kodu zaten bilir.

**Giriş ve ad onayı sayfaları `same-origin` kullanır (linkli sayfadaki gibi `no-referrer` değil).**
Dönüş adresinde linkin kodu olabilir, ikisi de onu başka siteye iletmez. `no-referrer` ise formu hangi sitenin gönderdiğini de gizler, Next bu yüzden girişi reddederdi.

**Herkese açık yapılan etkinliğin kodu silinmez.**
Dağıtılmış linkler normal sayfaya yönlendirilir. Yönlendirme geçicidir: kalıcı olsaydı tarayıcı onu saklar, etkinlik yeniden linkli olunca kişiyi kapalı adrese götürürdü.

**İptal edilen etkinliğin linki yenilenmez.**
Yenilenseydi linki elinde olanlar "bulunamadı" görür, iptali öğrenemezdi.

**Demo ayrı bir sistem değil, bir işarettir.**
Ayrı kod yazmak iki kat iş ve iki kat hata demek. Demoyu deneyen kişi de gerçek kodu dener.

**Herkes kendi demo hesabını alır (ortak hesap yok).**
Ortak hesapta herkes tek kişi sayılır, kontenjan ve bilet denenemezdi.

**Kullanıcıların demo etkinlikleri yalnızca linkle açılır.**
Demoya herkes girebilir. Listede görünselerdi uygunsuz bir başlık ziyaretçilerin karşısına çıkabilirdi.

**Demo ayarı veritabanında tutulur (Vercel ayarında değil).**
Yönetici sayfasından anında kapanır, siteyi yeniden yayınlamak gerekmez.

**Demo, otomatik temizlik (5.3) bitene kadar yayında kapalı.**
Demo ile geçici hesaplar ve IP kaydı da başlıyor. Otomatik temizlik olmadan "kısa sürede silinir" sözü tutulamazdı.

## Tasarım

**Zemin beyaz, düğmeler siyah.**
Renk afişlerden gelir. Sayfanın kendisi renksiz olunca altı afiş renginin hepsiyle uyumlu kalır ve düğme her sayfada aynı görünür.

**Dokunulan her şey en az 44px.**
Site en çok telefonda kullanılacak. Küçük linklere parmakla isabet etmek zordur.

**Fontlar `next/font` ile, `latin-ext` dahil yüklenir.**
Font dosyaları kendi sitemizden gelir, ziyaretçinin tarayıcısı Google'a bağlanmaz. `latin-ext` olmasa ş, ğ ve ı başka bir fontla görünürdü.

**Hazır şekil ve renkler (görsel yükleme değil).**
Yüklenen dosya saklama yeri, boyut sınırı ve uygunsuz içerik denetimi ister. Hazır şekillerle her afiş düzgün görünür, kulüp de tasarım yapmak zorunda kalmaz.

**Veritabanında yalnızca anahtar saklanır (SVG ya da renk kodu değil).**
SVG içinde zararlı kod olabilir, rastgele renk ise yazıyı okunmaz yapabilir. Anahtar saklanınca bir çizim düzeltildiğinde eski etkinlikler de kendiliğinden düzelir.

**Kulübün varsayılan afişi vardır, etkinlik onunla başlar.**
Kulübün etkinlikleri birbirine benzer, yetkili her seferinde seçim yapmak zorunda kalmaz. Seçilmezse düz mavi olur, böylece hiçbir etkinlik afişsiz kalmaz.

**Telefonda boydan boya şerit, bilgisayarda kart.**
Dar ekranda kenar boşlukları yazıya ve şekle yer bırakmaz. Geniş ekranda ise boydan boya şerit çok uzar, kartlar yan yana sığar.

**Yazı ve şekil ayrı alanlarda durur.**
Şeklin birkaç rengi vardır, üstüne binen yazı bazı renklerde okunmazdı. Bu yüzden yer kalmayınca şekle taşmak yerine başlık küçülür.

**Aynı renkte iki afişin arasında 4px boşluk vardır.**
Telefonda afişler bitişiktir. Boşluk olmasa aynı renkteki iki etkinlik tek afiş gibi görünürdü.

**Düz renkte gün sayısı yazılır.**
Şekil seçilmeyen afiş boş görünmez, sayı da işe yarar bir bilgidir.

**"Bilet okut" sayfasında afiş rengi yoktur.**
Kapıda renk sonucu anlatır: yeşil geçerli, sarı kullanılmış, kırmızı geçersiz. Yeşil bir afiş "geçerli" sanılabilirdi.

**shadcn/ui 2.1'de kurulur (1.5'te değil).**
Pencere ve seçim kutusu gibi parçalar ilk kez yönetici sayfasında gerekiyor. Şimdiki sayfalara iki düğme biçimi yetiyor.

## Araçlar ve çalışma şekli

**Neon (Supabase değil).**
İkisinin de ücretsiz planı var. Neon uykudan ilk istekte kendisi uyanıyor. Supabase düşük kullanımda projeyi yaklaşık bir hafta sonra durduruyor ve elle açmak gerekiyor.

**Better Auth (Auth.js değil).**
Auth.js ekibi Better Auth'a katıldı ve yeni projeler için onu öneriyor.

**Drizzle.**
SQL'e yakın yazılıyor, bu yüzden SQL de öğretiyor. Satır kilidini destekliyor.

**Sabit `test` adresi, ancak 4.2'de.**
Telefon kamerası HTTPS istiyor, onaylanmamış kod ise yayına çıkmamalı. Daha önce gerekmediği için ilk adımları büyütmüyor.

**Testler ayrı bir veritabanında çalışır.**
Testler veri ekleyip siliyor. Geliştirme verisini bozmamaları için yalnızca adı `_test` ile biten veritabanını kabul ediyorlar.

**GitHub'da tarayıcı testleri 4 işçiyle çalışır (2 değil).**
Testler zamanın çoğunu veritabanı cevabını bekleyerek geçirir: GitHub'ın bilgisayarı Amerika'da, veritabanı Frankfurt'ta. Beklerken işlemci boş durduğu için daha çok test yan yana çalışabilir.

**Uygulamada test girişi yok.**
"Yayında kapalı" bir giriş adresi, yanlış bir ayarla açılabilirdi. Oturumu test kodu kendi veritabanında açtığı için yayında kapatılacak bir şey kalmıyor.

**Better Auth'un yalnızca Google dönüş adresi dışarı açıktır.**
Kütüphane profil değiştirme gibi hazır adreslerle geliyor. Açık olsalardı kendi kurallarımızın çevresinden dolaşılabilirdi. Giriş ve çıkış bizim kodumuzdan geçiyor.

**Yönetici komutu bağlantıyı `.env.local`'den okumaz, sorar.**
Hangi veritabanında çalıştığı böylece her seferinde bilinçli seçilir. Yayın bağlantısı da bilgisayarda bir dosyada durmaz.

**shadcn/ui'nin yalnızca dört parçası var: düğme, yazı kutusu, seçim, onay penceresi.**
Kurulumla gelen karanlık tema, ek font, simge ve animasyon paketleri kullanılmadığı için çıkarıldı. Parçalar `tasarim/ui/` içinde, bizim renk ve düğme biçimlerimizle.

**Google'ın verdiği anahtarlar saklanmaz.**
Google adına bir işlem yapmıyoruz. Saklamadığımız anahtar çalınamaz.

**Oturum 30 gün sürer ve uzamaz.**
Sayfa açılırken çerez yenilenemiyor. Uzatmaya çalışmak yerine ayda bir yeniden giriliyor.

**İletişim e-postası `CONTACT_EMAIL` ayarından okunur (koda yazılmaz).**
Depo herkese açık. Adres yalnızca gizlilik sayfasında görünür ve kod değişmeden değiştirilebilir.

**Önizlemelerde Google girişi yoktur.**
Önizleme adresi her branch'te değişiyor, Google ise adresin tamamını önceden istiyor. Telefonda denemek için 4.2'de sabit `test` adresi geliyor.
*29 Aralık 2026:* `test` adresi kuruldu, giriş önizlemelerden yalnızca onda açık.

**QR'ı `jsqr` okur (tarayıcının kendi okuyucusu değil).**
iPhone Safari'de hazır QR okuyucu yok. `jsqr` tek parça JavaScript'tir, sayfanın dosyalarının içine girer. Daha güçlü okuyucular (zxing) ayrı bir WebAssembly dosyası ister ve onu varsayılan olarak dış adresten indirir. Bizim QR'ımız küçük ve ekranda net olduğu için gerek yok.

**Yayın migration'ı Production derlemesinde çalışır (elle değil).**
Unutulmaz ve yayın bağlantısını bilgisayarda tutmak gerekmez. Migration başarısız olursa yeni site yayına çıkmaz.

**Merge, PR ile yapılır.**
Testlerin sonucu ve değişiklikler tek yerde görünür, testleri geçmeyen kod yayına çıkmaz.

## Kaynaklar

- [Neon ücretsiz plan sınırları](https://neon.com/faqs/free-plan-limits-and-quotas)
- [Supabase proje durdurma](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Drizzle ve Neon bağlantısı](https://orm.drizzle.team/docs/connect-neon)
- [Vercel zamanlayıcı sınırları](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Vercel branch adresleri](https://vercel.com/docs/deployments/generated-urls)
- [Better Auth ve Auth.js karşılaştırması](https://blog.logrocket.com/best-auth-library-nextjs-2026/)
