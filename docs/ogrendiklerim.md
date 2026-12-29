# Öğrendiklerim

Projede karşıma çıkan konuların kısa ve basit anlatımı. Neden öyle seçildikleri [kararlar.md](kararlar.md) dosyasındadır.

## Son yer yarışı (3.1)

**Sorun:** Etkinlikte 1 yer var. Ayşe ve Mehmet aynı anda "Kaydol"a basıyor. Site her kayıtta iki iş yapar: önce boş yer var mı diye bakar, sonra bileti yazar. İki istek de bakma işini, diğerinin bileti yazılmadan bitirirse ikisi de "1 yer var" görür. Sonuç: 1 yere 2 bilet.

Buna yarış denir (İngilizcesi "race condition"). Tek başına denerken hiç görünmez, çünkü iki isteğin aynı ana denk gelmesi gerekir.

**Çözüm:** Kayıt başlarken veritabanında o etkinliğin satırı kilitlenir. Kilit bir isteğin elindeyken diğeri bekler. Bekleyen istek kilidi alınca yerleri yeniden sayar, bu yüzden dolduğunu görür.

**Sıra önemli:** Önce kilitle, sonra say. Önce sayıp sonra kilitleseydik bekleyen istek eski sayıyla karar verirdi ve kilit bir işe yaramazdı.

**Yarışı görmek için:** [son-yer-yarisi.html](son-yer-yarisi.html) dosyasına çift tıkla, tarayıcıda açılır. Önce "Kilitsiz", sonra "Kilitli" düğmesine bas.

**Gerçekten çalıştığını nasıl biliyoruz?** Test, 1 yer kalmışken 20 kişiyi 20 ayrı bağlantıdan aynı anda kaydettirir.

| | Bilet alan |
|---|---|
| Kilit varken | 1 kişi |
| Kilit geçici olarak kaldırılınca | 20 kişi, test kaldı |

İkinci satır, testin yarışı gerçekten yakaladığını gösterir. Kod: `etkinlik/islemler.ts` içindeki `kilitle` ve `kaydol`. Test: `tests/kayit.test.ts`.

**İkinci güvence:** Aynı kişinin bir etkinlikte iki bileti olamaz. Bunu kod da kontrol eder, veritabanı da. Kodda bir hata olsa bile veritabanı ikinci bileti yazmaz.

## Yetki kontrolü (3.1)

**Sorun:** Düğmeyi gizlemek kimseyi durdurmaz. Düğme yalnızca sunucuya istek gönderir. Biri aynı isteği düğme olmadan da gönderebilir, içindeki bilgiyi de değiştirebilir.

**Çözüm:** Karar her zaman sunucuda verilir. İki ayrı soru vardır:

1. **Sen kimsin?** Cevap istekte yazan addan değil, giriş yapınca verilen oturumdan gelir.
2. **Bunu yapabilir misin?** Cevap her istekte veritabanından okunur. Dün yetkili olan kişi bugün olmayabilir.

**Projeden örnek:** Yalnızca linkle açılan bir etkinliğe kaydolmak için linkteki gizli kod gerekir. Biri etkinliğin numarasını bir yerden öğrenip istek gönderse de sunucu geçerli kodu ister ve "bulunamadı" der. Link yenilendiyse eski kod da işe yaramaz.

**Neden "yetkin yok" değil de "bulunamadı"?** "Yetkin yok" demek, orada bir şey olduğunu söylemektir.

**Kilitle bağlantısı:** Yetki, link ve saat de kilit alındıktan sonra kontrol edilir. İstek sırada beklerken etkinlik iptal edilmiş ya da başlamış olabilir.

## QR bilet (3.2)

**QR nedir?** Bir yazının siyah beyaz karelerle çizilmiş halidir. Telefon kamerası kareleri okuyup yazıyı geri çıkarır. QR bir kilit ya da şifre değildir: gören herkes içindekini okuyabilir.

**O zaman içine ne yazıyoruz?** Yalnızca uzun, rastgele bir yazı:

`3f9a1c…` (40 karakter)

Buna **token** denir. Vestiyer fişi gibi düşün: fişte adın yazmaz, yalnızca numara vardır. Numaranın kime ait olduğunu vestiyerdeki defter bilir. Bizde defter veritabanıdır. Biri QR'ı okusa da adını ya da e-postanı öğrenemez.

**Neden 1, 2, 3 diye numara vermiyoruz?** Biletin 57 ise 58'in de olduğunu tahmin edersin ve onun QR'ını kendin çizersin. Rastgele token'da tahmin edilecek bir sıra yoktur. Olası token sayısı 49 basamaklıdır, deneyerek bulunamaz.

**"Güvenli rastgele" ne demek?** Bilgisayarın sıradan rastgele sayıları (`Math.random`) bir formülden gelir, birkaçını gören sonrakini hesaplayabilir. Güvenli olanı (`node:crypto`) hesaplanamaz.

**Kısa kod ne işe yarar?** Kamera çalışmazsa görevli `K7PM 4XRT` gibi 8 karakteri elle yazar. İçinde 0 ile O, 1 ile I ve L yoktur, çünkü birbirine karışırlar.

**İki bilete aynı kısa kod çıkarsa?** Çok düşük ihtimal ama olabilir. Veritabanı aynı kodu ikinci kez kabul etmez, site de hata vermek yerine yeni bir kod dener.

**Ekran görüntüsünü alan ne olur?** Girebilir: kapı yalnızca kodu görür, ilk okutan girer. Bu yüzden bilette "kimseyle paylaşma" yazar ve görevli adı kimlikle karşılaştırabilir.

**Bileti kim açabilir?** Yalnızca sahibi. Sunucu "böyle bir bilet var mı?" diye değil, "**bu kişinin** böyle bir bileti var mı?" diye sorar. Kulüp yetkilisi ve yönetici de "bulunamadı" görür.

**Gerçekten çalıştığını nasıl biliyoruz?** Test bilet sayfasını açar, ekran görüntüsünü alır ve QR'ı ayrı bir okuyucu programla okur. İçinden çıkan yazı veritabanındaki token'la aynı olmalıdır.

Kod: `bilet/kodlar.ts` (kodları üretir), `app/bilet/qr-kod.tsx` (QR'ı çizer), `bilet/islemler.ts` (sahibini kontrol eder). Test: `tests/bilet.test.ts` ve `tests/tarayici/bilet.spec.ts`.

## Aynı bilet iki kapıda aynı anda okutulursa ne olur? (4.1)

**Kısa cevap:** Yalnızca bir kapıda "Geçerli" çıkar. Diğerinde "Zaten kullanıldı" yazar.

**Sorun:** Ayşe biletinin ekran görüntüsünü Mehmet'e atıyor. İkisi iki ayrı kapıda, aynı anda bileti gösteriyor. Site her okutmada iki iş yapar: önce "bu bilet kullanılmış mı?" diye bakar, sonra "kullanıldı" yazar. İki kapı da diğeri yazmadan bakarsa ikisi de "kullanılmamış" görür ve iki kişi tek biletle girer.

**Çözüm:** Tek anahtarlı bir oda düşün. Biletlerin defteri bu odada durur. İki görevli aynı anda gelse de anahtarı biri alır, diğeri kapıda bekler.

1. A kapısının isteği anahtarı alır, deftere bakar: "kullanılmamış".
2. Deftere "kullanıldı, saat 19.02, okutan şu kişi" yazar ve anahtarı bırakır. A kapısında "Geçerli" çıkar.
3. B kapısının isteği anahtarı alır, deftere **şimdi** bakar: "kullanıldı". B kapısında "Zaten kullanıldı" çıkar.

Bu beklemeyi görevli fark etmez, saniyeden çok daha kısadır. Anahtarın adı veritabanında **kilit**tir.

**Hangi kapı kazanır?** Anahtarı önce alan. Bu, düğmeye önce basan olmayabilir, çünkü birinin interneti daha yavaş olabilir. Önemli olan kazananın her zaman tek olmasıdır.

**Site kimin gerçek sahip olduğunu bilir mi?** Hayır. Mehmet önce okuttuysa Mehmet girer. "Zaten kullanıldı" ekranında bu yüzden ad ve ilk giriş saati yazar: görevli kimliğe bakıp durumu anlayabilir.

**İnternet yavaşsa?** Bilet okutulmuş ama "Geçerli" cevabı yolda kaybolmuş olabilir. Ekranda gri "Bağlantı yok" çıkar. Görevli yeniden dener ve "Zaten kullanıldı, Ayşe, 10 saniye önce" görür. Saat çok yakınsa ve karşısındaki Ayşe'yse, o kaydı büyük ihtimalle az önce kendisi açmıştır.

**Aynı anda iptal gelirse?** Okutma başlangıçtan 2 saat önce açılır, o sırada kayıt da iptal edilebilir. İptal de aynı anahtarı bekler, yine yalnızca biri olur: okutma önceyse iptal reddedilir, iptal önceyse kapıda "İptal edilmiş" çıkar.

**Neden iki kilit var?** Önce etkinlik, sonra bilet kilitlenir. Herkes aynı sırayla kilitlemezse biri etkinliği, diğeri bileti tutup birbirini sonsuza kadar bekleyebilir.

**Gerçekten çalıştığını nasıl biliyoruz?** Test aynı bileti 10 ayrı bağlantıdan aynı anda okutur.

| | "Geçerli" çıkan |
|---|---|
| Kilit varken | 1 okutma |
| Kilit geçici olarak kaldırılınca | 10 okutma, test kaldı |

Kod: `kapi/islemler.ts` içindeki `okut` ve `biletiKullan`. Test: `tests/kapi.test.ts`.
