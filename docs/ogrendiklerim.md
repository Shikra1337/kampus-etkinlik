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
