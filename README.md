# Vaktinde

**Öğün saatlerini, çay/kahve alışkanlıklarını ve ilaç-takviye etkileşimlerini dikkate alarak çakışmasız günlük kullanım planı üreten %100 tarayıcı içi (local-first) web uygulaması.**

> **Not:** Vaktinde tamamen tarayıcınızda çalışır; üyelik, backend veya veritabanı yoktur. Sağlık bilginiz cihazınızdan dışarı çıkmaz.

---

## Neden Vaktinde?

Birden fazla ilaç veya takviye kullanırken günlük plan kurmak düşündüğünüzden hızlı karmaşıklaşır:

- **Tiroid ilacı** kahvaltıdan önce aç karnına alınmalı, demir/kalsiyum/magnezyum ile arasında en az **4 saat** olmalıdır.
- **Demir takviyesi** çay ve kahveden en az **2 saat** ayrı tutulmalı, mümkünse emilimi artıran **C Vitamini** ile aynı saatte eşleştirilmelidir.
- **Antibiyotik** ve **probiyotik** arasında en az **2 saat** boşluk bırakılmalı, çoklu dozlar gün içine dengeli dağıtılmalıdır.
- Tüm bunları çözerken kullanıcıyı günde 7–8 ayrı alarmla boğmak yerine, uyumlu olanları **en az alarmda** gruplamak gerekir.

**Vaktinde**, tüm bu kuralları tarayıcı içinde çalışan saf TypeScript bir **kısıt çözücü motor (CSP)** ile milisaniyeler içinde çözer ve her dozun neden o saatte olduğunu şeffaf doğrulama rozetleriyle gösterir.

---

## Öne Çıkan Özellikler

- **Günlük Rutin & Çay/Kahve Koruması:** Uyanma/uyuma saatleri (gece yarısını geçen rutinler dahil), tek tıkla açılıp kapatılabilen (`null`) kahvaltı/öğle/akşam öğünleri ve sınırsız çay/kahve saati tanımlama.
- **36 Kalemlik Türkçe Katalog + Serbest İlaç:** 6 kategoride etken madde/sınıf tabanlı katalog, Türkçe karakter duyarsız (`normalizeTurkish`) anahtar kelime araması, sınırsız serbest ilaç ekleme ve her kuralı satır içi özelleştirme.
- **Etiket Tabanlı Etkileşim & Pozitif Sinerji Motoru:** 10 zamanlama etkileşim kuralı, kullanıcıya özel ilaç çifti ayırma (`customSeparations`) ve 2 pozitif sinerji kuralı (**Demir + C Vitamini**, **D Vitamini + Omega-3**).
- **Görsel Günlük Ritim Çubuğu & Zaman Çizelgesi:** Uyanma–uyuma aralığında öğünleri, çay/kahve saatlerini ve yerleşen ilaç alarmlarını orantılı konumlandıran, yakın saatleri çakışmasız 2 kademeli gösteren etkileşimli ritim çubuğu.
- **Çakışma Tanılaması:** İmkânsız veya aşırı sıkışık senaryolarda en fazla ilacı yerleştiren kısmi çözüm (`partial`) ile Türkçe neden ve somut çözüm önerisi (`ConflictDiagnostic`).
- **Tek Tıkla Demo Senaryoları:** *Demir & Vitamin Kürü*, *Antibiyotik & Probiyotik* ve *Tiroid & Günlük Takviyeler* hazır planları.
- **RFC 5545 `.ics` Takvim Aktarımı:** Günlük tekrarlı (`RRULE:FREQ=DAILY`) ve bildirimli (`VALARM`) standart `.ics` dosyası üretimi (Google Takvim, Apple Takvim ve Outlook uyumlu).
- **Sunucusuz Linkle Paylaşım (`#plan=...`):** Plan verisi UTF-8 güvenli Base64URL ile URL hash'ine kodlanır; hash sunucuya iletilmez ve açıldığında şema doğrulamasından geçer.
- **Yazdırılabilir Buzdolabı Kartı (`@media print`):** Haftalık işaretleme kutucuklu (`Pzt–Paz`), tek sayfalık yüksek kontrastlı baskı görünümü.
- **Yerel Kalıcılık:** Planınız `localStorage` içinde sürüm zarfı ve şema doğrulamasıyla otomatik saklanır.

---

## Kısıt Çözücü Mimarisi (`src/engine/`)

Çözücü arayüzden tamamen bağımsız, saf TypeScript modülleri olarak tasarlanmıştır:

1. **Aday Slot Üretimi (`constraints.ts`):** Uyanıklık penceresi 30 dakikalık slotlara bölünür; öğün kuralları (`empty`, `before_meal`, `with_food`, `any`), çay/kahve koruma pencereleri ve çoklu doz sınırlarıyla tekil ön-filtreleme yapılır.
2. **CSP Arama (`solver.ts`):**
   - **MRV (Minimum Remaining Values)** + kısıt derecesi eşitlik bozucusu ile en kısıtlı doz değişkeni önce seçilir.
   - **Forward Checking** ile her atamada kalan değişkenlerin domain'leri anında daraltılır; çoklu dozlarda simetri kırma (`t_0 < t_1 < ...`) uygulanır.
   - **Geçerli Üst Sınırlı Branch-and-Bound** ve düğüm bütçesi ile hem optimuma yakın/en iyi çözüm hızlı bulunur hem de tarayıcı kilitlenmesi önlenir.
3. **Yumuşak Skorlama:** Alarm sayısını azaltan gruplama, pozitif sinerji eşleştirmesi, çoklu dozlarda dengeli aralık ve vakit tercihi uyumu birlikte optimize edilir.

---

## Teknoloji Yığını

- **Arayüz:** React 19, TypeScript 5.7 (`strict`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Derleme & Test:** Vite 6, Vitest 3 (`environment: 'node'`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)

---

## Klasör Yapısı

```text
├── .github/workflows/ci.yml   # Otomatik tip kontrolü, test ve build akışı
├── public/favicon.svg         # Uygulama ikonu
├── src/
│   ├── engine/
│   │   ├── types.ts           # Veri modelleri ve çözücü kontratları
│   │   ├── constraints.ts     # Saat, öğün, kafein, aralık kuralları ve rozetler
│   │   ├── solver.ts          # MRV + Forward Checking + Branch-and-Bound çözücü
│   │   └── solver.test.ts     # Motor birim testleri (17 test)
│   ├── data/
│   │   ├── catalog.ts         # 6 kategoride 36 ilaç/takviye ve Türkçe arama
│   │   ├── interactions.ts    # 10 etkileşim + 2 pozitif sinerji kuralı
│   │   └── presets.ts         # Varsayılan rutin ve 3 hazır demo senaryosu
│   ├── utils/
│   │   ├── icsExport.ts       # RFC 5545 .ics takvim dışa aktarımı
│   │   ├── shareLink.ts       # Sunucusuz #plan=... kodlama/çözme ve doğrulama
│   │   ├── storage.ts         # Güvenli localStorage kalıcılığı
│   │   └── utils.test.ts      # Aktarım ve kayıt testleri (10 test)
│   ├── components/
│   │   ├── RoutinePanel.tsx   # Uyanıklık, öğün ve çay/kahve ayarları
│   │   ├── MedicationForm.tsx # Aktif ilaç listesi, katalog araması ve kural çekmecesi
│   │   ├── TimelineView.tsx   # Günlük ritim çubuğu, zaman çizelgesi ve özetler
│   │   └── FridgeCard.tsx     # @media print haftalık buzdolabı kartı
│   ├── App.tsx                # Ana uygulama orkestrasyonu
│   ├── index.css              # Tema ve baskı stilleri
│   └── main.tsx               # React giriş noktası
```

---

## Kurulum ve Geliştirme

Gereksinim: **Node.js 20+** (proje Node 24 ile geliştirilip test edilmiştir).

```bash
# Bağımlılıkları yükle
npm install

# Geliştirme sunucusunu başlat (http://localhost:5173)
npm run dev

# TypeScript tip kontrolü
npm run typecheck

# Birim testlerini tek seferde çalıştır (27 test)
npm run test:run

# Üretim derlemesi oluştur
npm run build
```

---

## Gizlilik ve Tıbbi Sorumluluk Reddi

- **Gizlilik:** Uygulama hiçbir sunucuya kişisel veri göndermez. Paylaşım bağlantılarındaki `#plan=...` parçası RFC standardı gereği HTTP isteklerine eklenmez; yalnızca bağlantıyı açan tarayıcıda çözülür.
- **Tıbbi Sorumluluk Reddi:** Vaktinde tıbbi tavsiye, tanı veya tedavi sunmaz. Katalogdaki varsayılan saat ve etkileşim aralıkları yaygın kabul görmüş genel zamanlama prensiplerini modeller ve tamamı kullanıcı tarafından özelleştirilebilir. Tedavi planınızda her zaman hekiminizin ve eczacınızın talimatı esastır.

---

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
