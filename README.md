# Sınıf Arkadaşım

`ders.zk.net.tr` için MEB kazanımlarına göre çalışan, öğrencinin seviyesine uygun yapay zekâ sınıf arkadaşı.

## Durum: Faz 2 (admin paneli + düzeltme 2)

Tamamlananlar:

- Next.js App Router + TypeScript + Tailwind iskeleti
- PostgreSQL + Prisma şeması, ilk migration ve rol/sınıf migration'ı
- Auth.js (e-posta/şifre + opsiyonel Google)
- `ADMIN | TEACHER | STUDENT` rolleri; sunucu tarafı `requireRole` / `requireStudentProfile` kontrolleri
- `Classroom`, `Enrollment`, `TeacherSubject` ve `AuditLog` modelleri
- İlk admin seed'i (`ADMIN_EMAIL`, `ADMIN_PASSWORD`)
- Öğrenci kaydı veritabanı ayarıyla yönetilir; env varsayılanı `false`
- Veli onayı `PENDING` başlar; onay e-postası ve rapor akışı Faz 7 kapsamında
- Kayıt, giriş, KVKK/veli bilgisi (ad, yakınlık, e-posta, telefon) ve opsiyonel sınıf kodu
- `Guardian`, `GuardianReport`, `ReportLink` şema temeli; rapor üretimi Faz 7'de
- Karşılama akışı: seviye, ders, ajan adı/avatar
- Korumalı öğrenci ana sayfası, ders ağacı, profil ve notlar ekranları
- Seviyeler ayrı `Level` tablosunda; admin tarafından yönetilir
- Admin paneli: durum, kullanıcı/rol yönetimi, öğretmen onayı, sınıf listesi, ayarlar
- Müfredat ağaç düzenleyici, yayın durumu (Taslak/Yayında/Arşiv), JSON/CSV içe aktarma önizlemesi
- Öğrenciye yalnızca seviye + ders + ünite + konu zinciri yayındaysa içerik gösterilir
- Veli kaydı, SHA-256 token, onay e-postası/logu ve veli onay kapısı
- Veritabanı tabanlı `STUDENT_SIGNUP_ENABLED` (60 sn cache) ve admin aç/kapat
- IP + e-posta tabanlı istek sınırı (15 dakikada 10 deneme)
- Denetim/kullanım kayıtları ve CSV dışa aktarma
- Docker Compose (app + PostgreSQL), standalone Dockerfile

Henüz yok: LLM/skills, içerik onay ekranı, öğretmen paneli, soru motoru, sınavlar, PDF/OCR, veli raporları. Bunlar sıradaki fazlarda.

## Gereksinimler

- Node.js 22+
- Docker + Docker Compose
- PostgreSQL 16 (Compose ile gelir)

## Yerel kurulum

```bash
cp .env.example .env
# .env içine AUTH_SECRET ve ilk admin bilgilerini yaz:
# ADMIN_EMAIL=admin@ornek.com
# ADMIN_PASSWORD=guclu-bir-sifre
# ADMIN_NAME=Sistem Yöneticisi
# Öğrenci kaydı admin panelindeki Ayarlar ekranından açılır.

docker compose up -d db
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

`http://localhost:3000` adresini aç. Admin girişinden sonra admin/öğretmen yönlendirmesi rol ile yapılır.

## Ortam değişkenleri

```env
POSTGRES_PASSWORD=sinif_dev_password
DATABASE_URL=postgresql://sinif:sinif_dev_password@localhost:5432/sinif_arkadasim?schema=public
AUTH_SECRET=...
AUTH_URL=http://localhost:3000
AUTH_TRUST_HOST=true
ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_NAME=Sistem Yöneticisi
STUDENT_SIGNUP_ENABLED=false
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=
LLM_MODEL=deepseek-chat
```

Google girişi yalnızca `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` doluysa görünür. Öğrenci kaydı veritabanındaki `STUDENT_SIGNUP_ENABLED` ayarı kapalıysa durur; env değeri yalnızca ilk varsayılandır. Admin `/admin/ayarlar` üzerinden açar.

SMTP boşsa veli onay e-postası gönderilmez; bağlantı sunucu günlüğüne yazılır.

## Test ve doğrulama

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Testler rol/yetki matrisini, yayın görünürlüğünü, token güvenliğini, ayar önbelleğini ve müfredat içe aktarmayı doğrular. `0005` migration’ı mevcut metin seviyelerini `Level` kayıtlarına taşır.

## Docker / Cloudflare Tunnel

```bash
cp .env.example .env
# POSTGRES_PASSWORD, AUTH_SECRET, AUTH_URL, ADMIN_EMAIL, ADMIN_PASSWORD doldur
docker compose up -d --build
```

Uygulama `127.0.0.1:3010` üzerinde çalışır. Cloudflare Tunnel ingress hedefi:

```text
ders.zk.net.tr -> http://localhost:3010
```

TLS Cloudflare Tunnel tarafından sonlandırılır; Caddy servisi kaldırıldı.

## Deploy notları

- Docker image Next.js `standalone` çıktısıyla çalışır; başlangıçta `prisma migrate deploy` çalışır.
- PostgreSQL verisi `postgres_data`, yüklemeler `uploads` volume'unda tutulur.
- Migration'lar container başlarken `prisma migrate deploy` ile uygulanır.
- Üretimde `AUTH_URL=https://ders.zk.net.tr` kullanılmalı.
- Öğrenci kaydı varsayılan kapalıdır; Faz 2'de admin panelinden yönetilecek.
- Müfredat seed edilmez; admin panelinden girilir.
- Veli raporları Faz 7'de e-posta kuyruğu, imzalı bağlantı ve PDF ile eklenecek.

## Klasörler

- `app/` — App Router sayfaları ve route handler'ları
- `components/` — auth, onboarding, layout bileşenleri
- `lib/` — db, authz, permissions, audit, validation
- `prisma/` — şema, migration'lar ve admin seed'i
- `skills/` — Faz 3'te eklenecek ajan becerileri
- `tests/` — Vitest testleri
