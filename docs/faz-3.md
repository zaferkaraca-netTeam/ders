# FAZ 3: LLM katmanı, beceri prompt'ları ve soru motoru

Önce bu görev metnini `docs/faz-3.md` olarak depoya kaydet ve commit et; çalışırken oradan takip et.

Bu fazda öğrenci arayüzü yok. Üretilen her şey admin panelinden görülür ve denetlenir. Bağımlılık sürümlerini yükseltme. Her adımın sonunda commit + push. Faz sonunda dur, özet ve test adımlarını ver.

## 0. Ön iş (önbellekten, siteye istek yok)
İlkokul Türkçe 1-4. sınıfta harf sırası atlayan 324 kazanımı incele: eksik görünen harf, bir önceki bileşenin metni içinde `…eder.h) …` gibi gömülü mü? Öyleyse ayrıştırıcı, bileşen metni içinde cümle sonu noktalamasından hemen sonra gelen ve sıradaki beklenen harfle eşleşen `x)` işaretinde metni bölsün. Önce/sonra sayılarını ver; fark ekranından uygula.

## 1. LLM katmanı (`lib/llm/`)
- OpenAI uyumlu tek istemci; `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` ortam değişkenlerinden. Doğrulama için ayrı model tanımlanabilsin (`LLM_VERIFY_MODEL`, boşsa aynı model).
- `generateJson(skill, girdi, zodŞeması)`: JSON modunda çağırır, Zod ile doğrular, geçersizse hata mesajını ekleyip bir kez yeniden dener, yine olmazsa hata döner.
- Zaman aşımı 60 sn, geçici hatalarda artan beklemeyle 2 yeniden deneme.
- Her çağrı `UsageLog`'a yazılır: kullanıcı, beceri adı ve sürümü, model, giriş/çıkış token, maliyet, süre, başarı durumu. Birim fiyatlar `AppSetting`'te.
- Bütçe freni: `AppSetting` içinde günlük toplam maliyet sınırı. Aşılınca üretim işleri durur, admin durum ekranında uyarı çıkar.
- API anahtarı ve tam prompt içerikleri hiçbir günlüğe ya da hata mesajına yazılmaz.

## 2. Beceri prompt'ları
- `SkillPrompt` (anahtar, sürüm, sistem metni, kullanıcı şablonu, çıktı şeması adı, aktif mi, oluşturan, tarih). Her kayıt değişmez; düzenleme yeni sürüm açar.
- `/admin/ajan`: beceri listesi, sürüm geçmişi, düzenleme, "bu sürümü etkinleştir", ve örnek bir konu seçip prompt'u deneme ekranı (çıktıyı ve maliyeti gösterir, veritabanına yazmaz).
- Bu fazda yazılacak beceriler: `soru-uret`, `soru-dogrula`, `acik-uclu-puanla`, `kazanim-konu-esle`. İlk sürümleri seed ile gelir.
- Ortak bağlam: `getTopicContext(topicId)` (yoksa yaz): eğitim sistemi, seviye, ders, ünite, ders saati, konu, ilgili kazanımlar ve süreç bileşenleri, anahtar kavramlar, genellemeler, kazanım notları. Konu eşleşmesi olmayan kazanımlarda ünitenin tüm kazanımları kullanılır.
- Dil: soru, dersin öğretim dilinde yazılır (İngilizce dersinde İngilizce, Almanca dersinde Almanca); açıklama ve çözüm Türkçe.

## 3. Soru yazım kuralları
- MEB'in çoktan seçmeli soru yazım kılavuzunu (https://tymm.meb.gov.tr/upload/kilavuz/coktan-secmeli-soru-yazim-kilavuzu.pdf) oku ve kurallarını kendi cümlelerinle, maddeler hâlinde `soru-uret` ve `soru-dogrula` becerilerine işle. Kılavuz metnini kopyalama.
- Her soru tek bir kazanımı, mümkünse tek bir süreç bileşenini ölçer (`outcomeId`, `outcomeComponentId`).
- Zorluk 1-5 için her seviyenin tanımı prompt'ta açık yazılır (işlem adımı sayısı, bilginin doğrudan mı dolaylı mı kullanıldığı, çeldirici yakınlığı).
- Çoktan seçmeli: seviyeye göre 3 ya da 4 seçenek (ilkokul 1-3. sınıf 3, diğerleri 4), tek doğru cevap, "hepsi/hiçbiri" yok, çeldiriciler tipik öğrenci hatasına dayanır ve her çeldiricinin hangi hatayı temsil ettiği kaydedilir.
- Görsel, tablo ya da grafik gerektiren soru bu fazda üretilmez.
- Çıktı alanları: kök, seçenekler, doğru cevap, adım adım çözüm, ipucu, zorluk, Bloom düzeyi, kazanım kodu, süreç bileşeni harfi, çeldirici gerekçeleri.

## 4. Doğrulama hattı
Üretilen her soru `PENDING` olur ve sırayla şu kontrollerden geçer; herhangi birinde kalırsa `REJECTED` ve nedeni kaydedilir:
1. **Kodla**: şema, seçenek sayısı, doğru cevabın seçeneklerde bulunması, yinelenen seçenek, uzunluk sınırları, yasaklı kalıplar.
2. **Kör çözüm**: doğrulayıcı modele soru cevap anahtarı olmadan verilir, çözmesi istenir. Bulduğu cevap anahtarla aynı değilse reddedilir.
3. **Rubrik**: doğrulayıcı kazanıma uygunluk, seviyeye uygun dil, tek doğru cevap, çeldirici kalitesi ve belirtilen zorlukla tutarlılık için 1-5 puan verir; herhangi biri 3'ün altındaysa reddedilir.
4. **Yineleme**: aynı kazanımda normalleştirilmiş kök metni çok benzer olan soru varsa (pg_trgm benzerliği 0,8 üzeri) reddedilir.
- Geçen soru `VERIFIED` olur. Reddedilen için bir kez yeniden üretim denenir.
- Sayısal cevaplı matematik sorularında cevap ayrıca kodla normalleştirilip karşılaştırılır (kesir, ondalık, birim).

## 5. İş kuyruğu ve işçi
- Web sürecinden `spawn` ile betik çalıştırma kaldırılır. `Job` tablosu (tür, yük, durum, deneme, hata, zamanlar) ve `docker-compose.yml`'da aynı imajdan ayrı bir `worker` servisi; işleri `FOR UPDATE SKIP LOCKED` ile çeker.
- MEB içe aktarma ve fark işleri de bu kuyruğa taşınır.
- İş türleri: `SORU_URET` (konu ya da kazanım, tür, zorluk, adet), `KAZANIM_KONU_ESLE` (ünite).
- Eşzamanlılık ve dakikalık çağrı sınırı `AppSetting`'ten. Yarıda kalan iş yeniden başlatmada kaldığı yerden sürer.

## 6. Soru bankası ve üretim yönetimi (admin)
- `Subject`'e `questionGenerationEnabled` (varsayılan kapalı). Soru çözmeye uygun olmayan derslerde (beden eğitimi, halk oyunları vb.) üretim yapılmaz; admin ders bazında açar.
- `/admin/sorular`: filtreler (ders, ünite, konu, kazanım, tür, zorluk, durum), soru önizleme (KaTeX ile), düzenle, onayla, reddet, arşivle. Reddedilenlerde neden görünür.
- `/admin/sorular/uret`: ders/ünite/konu seç, tür ve zorluk dağılımı ve adet gir, tahmini maliyeti gör, işi başlat; ilerleme ve sonuç özeti.
- Kapsam raporu: kazanım ve süreç bileşeni başına doğrulanmış soru sayısı; hiç sorusu olmayan kazanımlar.
- İnsan onayı ayarı: `AppSetting` ile "doğrulanan soru doğrudan kullanılabilir" ya da "admin/öğretmen onayı şart". Varsayılan: onay şart.
- Soru üzerindeki her değişiklik `AuditLog`'a.

## 7. Diğer beceriler
- `acik-uclu-puanla`: kazanım, soru, örnek çözüm ve rubrik verilir; puan, kısa geri bildirim ve eksik adımı döndürür. Bu fazda yalnızca fonksiyon ve test; arayüz öğrenci fazında.
- `kazanim-konu-esle`: ünitedeki kazanımları konularla eşleştirir, güven puanıyla `OutcomeTopic`'e `OTOMATIK` ve `NEEDS_REVIEW` olarak yazar. `/admin/mufredat/eslestirme` ekranında düşük güvenliler listelenir, admin onaylar ya da düzeltir.

## 8. Testler
- LLM çağrıları testlerde sahte istemciyle; gerçek API'ye istek atılmaz.
- Şema doğrulama ve yeniden deneme, kör çözüm uyuşmazlığında ret, yineleme tespiti, bütçe freninin işi durdurması, işçinin aynı işi iki kez almaması, sayısal cevap normalleştirme.

## 9. Kabul
`ilkokul-matematik-dersi` 1. sınıf 1. tema için her kazanımdan 5 çoktan seçmeli soru üret. Raporla: üretilen, doğrulanan, reddedilen sayıları ve ret nedenleri; toplam token ve maliyet; 5 örnek soru (çözümüyle). Bu rapor gelmeden başka ders için üretim başlatma.
