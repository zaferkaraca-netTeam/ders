# Sınıf Arkadaşım

`ders.zk.net.tr` için MEB kazanımlarına göre çalışan, öğrencinin sınıf seviyesine uygun yapay zekâ sınıf arkadaşı.

## Durum: Faz 1

Tamamlananlar:

- Next.js App Router + TypeScript + Tailwind iskeleti
- PostgreSQL + Prisma şeması ve ilk migration
- Auth.js (e-posta/şifre + opsiyonel Google)
- Kayıt, giriş, KVKK/veli e-postası alanları
- Karşılama akışı: sınıf, ders, ajan adı/avatarı
- 5. sınıf Matematik seed'i: 6 ünite, 18 konu, 26 kazanım
- Korumalı ana sayfa, ders ağacı, profil ve notlar ekranları
- Docker Compose (app + PostgreSQL + Caddy) ve Caddyfile

Henüz yok: LLM/skills, sohbet, soru motoru, sınavlar, PDF/OCR, admin panel. Bunlar sıradaki fazlarda.

## Gereksinimler

- Node.js 22+
- Docker + Docker Compose
- PostgreSQL 16 (Compose ile gelir)

## Yerel kurulum

```bash
cp .env.example .env
# AUTH_SECRET üret:
openssl rand -base64 32
docker compose up -d db
npm install
npx prisma migrate deploy
npm run db:seed
npm run dev
```

`http://localhost:3000` adresini aç.

## Ortam değişkenleri

```env
DATABASE_URL=postgresql://sinif:sinif_dev_password@localhost:5432/sinif_arkadasim?schema=public
AUTH_SECRET=...
AUTH_URL=http://localhost:3000
AUTH_TRUST_HOST=true
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
LLM_BASE_URL=https://api.deepseek.com
LLM_API_KEY=
LLM_MODEL=deepseek-chat
```

Google girişi yalnızca `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` doluysa görünür.

## Test ve doğrulama

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Faz 1 testleri müfredat bütünlüğünü ve kayıt/karşılama şemalarını doğrular.

## Docker ile çalıştırma

```bash
cp .env.example .env
# .env içinde POSTGRES_PASSWORD, AUTH_SECRET ve AUTH_URL değerlerini doldur
docker compose up -d --build
```

Uygulama `app:3000` üzerinde çalışır; Caddy `ders.zk.net.tr` için otomatik HTTPS yapar. DNS A/AAAA kaydı sunucuya yönlendirilmelidir.

## Deploy notları

- Caddy 80/443 portlarını dinler.
- PostgreSQL verisi `postgres_data`, yüklemeler `uploads` volume'unda tutulur.
- Migration'lar container başlarken `prisma migrate deploy` ile uygulanır.
- Üretimde `AUTH_URL=https://ders.zk.net.tr` kullanılmalı.
- Dosya yükleme limiti faz 5'te eklenecek; şimdilik sadece `MAX_UPLOAD_MB=20` hazır.

## Klasörler

- `app/` — App Router sayfaları ve route handler'ları
- `components/` — auth, onboarding, layout bileşenleri
- `lib/` — db, auth yardımcıları, validation
- `prisma/` — şema, migration, seed ve 5. sınıf Matematik verisi
- `skills/` — faz 2'de eklenecek ajan becerileri
- `tests/` — Vitest testleri
