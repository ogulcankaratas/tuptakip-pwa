# TüpTakip — QR Kod Tabanlı Tüp Tüketim ve Envanter Takip Platformu

Medikal (hastane) ve endüstriyel (kaynak/üretim atölyesi) gaz tüplerinin kalan gaz miktarını, canlı sanal geri sayımını (Virtual Gauging), kantar ağırlığını, sızıntı/anomali alarmlarını ve dolum ikmal süreçlerini takip eden mobil öncelikli PWA web uygulaması.

## Özellikler
- **Ana Gösterge Paneli (`/`):** Toplam, aktif kullanımda, kritik seviye (`<30 dk` veya `<%15`), sızıntı/anomali ve boş tüp KPI kartları; canlı saniyelik geri sayım; lokasyon filtresi.
- **Optik Tarayıcı (`/scan`):** `html5-qrcode` ile arka kamera (`facingMode: "environment"`), çoklu format (`QR_CODE`, `DATA_MATRIX`, `CODE_128`, `CODE_39`, `EAN_13`), el feneri / flaş (`torch`) kontrolü, HD sürekli otomatik odaklama, kare/barkod kadraj seçici ve manuel kod girişi.
- **3 Saniyelik Tüp Kontrol Kartı (`/t/[qr_code]`):**
  - **Sıkıştırılmış Gazlar (`O2`, `Medikal Hava`, `Argon`, `Azot`):** `V = (P × V_su) / Z` formülü, dokunmatik `0–300 bar` sürgüsü, tek dokunuşlu basınç ve medikal/endüstriyel debi profilleri.
  - **Sıvılaştırılmış Gazlar (`CO2`, `N2O`, `Asetilen`):** Basınçsız, yalnızca kantar brüt ağırlığı (`kg`) ve otomatik dara düşümü (`m_net = m_brüt − TW`).
  - **Sızıntı / Açık Vana Tespiti:** Aktif tüpte girilen gerçek değer sanal tahminden `%15`'ten fazla düşükse otomatik alarm ve tarihçe kaydı.
- **Envanter, QR Etiket Basımı & İkmal (`/admin`):** Yeni tüp ekleme, `qrcode.react` ile yazdırılabilir QR etiket sayfası (`@media print`) ve boş tüpler için Excel uyumlu CSV/yazdırılabilir **Dolum Sipariş Listesi**.
- **Bulut Veritabanı ve Çoklu Cihaz Senkronizasyonu:** Cloudflare Workers API ([worker/index.ts](./worker/index.ts)) ve Cloudflare D1 SQLite veritabanı (`tup-takip-db`, şema: [database/d1-schema.sql](./database/d1-schema.sql)) üzerinden tüm telefon ve bilgisayarlarda ortak canlı veri paylaşımı; anlık açılış ve çevrimdışı koruma için yerel önbellek desteği.
- **PostgreSQL Şeması:** İsteğe bağlı harici PostgreSQL geçişi için hazır tam veritabanı şeması [database/schema.sql](./database/schema.sql) dosyasında yer alır.

## Yerel Çalıştırma ve Yayınlama

```bash
npm install
npm run dev
```

Üretim derlemesi ve Cloudflare Workers + D1 yayını:

```bash
npm run typecheck
npm run build
npx cf deploy
```
