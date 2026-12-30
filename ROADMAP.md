# Paket Dağıtım Rota Optimizasyonu: Roadmap

Bu belge, kodlamayı yapacak model/geliştirici için yazıldı. Fazları sırayla uygula. Her fazın sonundaki **kabul kriterleri** sağlanmadan sonrakine geçme. İlk teslimat Faz 0-3'tür; Faz 4 ve sonrası kullanıcı onayıyla başlar.

## 1. Amaç

- **Girdi:** 1 base (başlangıç) noktası ve N teslimat noktası (enlem, boylam).
- **Çıktı:** Base'den çıkıp her noktaya bir kez uğrayan ve base'e dönen en kısa turun **teslimat sırası** ve toplam mesafesi.

Bu, Gezgin Satıcı Problemi'dir (TSP). "Çevresi en kısa çokgen" tarifi, mesafeler kuş uçuşu alındığında TSP'nin birebir karşılığıdır. Convex hull ile karıştırılmamalı: hull içeride kalan noktaları atlar, bizde tüm noktalar köşe olmak zorunda.

### İlk teslimatın kapsamı dışında
Trafik, birden fazla araç, araç kapasitesi, teslimat saat aralıkları, kullanıcı girişi, veritabanı, mobil uygulama.

### Bilinen sınırlama
Kuş uçuşu mesafe; tek yönleri, köprüleri, deniz ve nehirleri görmez. Örneğin İstanbul Boğazı'nın iki yakasındaki noktalar yakın görünebilir ve sıra sahada kötü çıkabilir. Bunun çözümü trafik değil, **gerçek yol mesafesidir** (Faz 4). Mesafe hesabı bu yüzden baştan değiştirilebilir bir katman olarak tasarlanır.

## 2. Teknoloji kararları

| İhtiyaç | Seçim | Neden |
|---|---|---|
| Dil | Python 3.12 | Makinede kurulu; optimizasyon paketleri güçlü |
| API | FastAPI + Uvicorn | Doğrulama ve `/docs` arayüzü hazır gelir |
| Optimizasyon | Google OR-Tools (`ortools`, Routing) | Hazır TSP çözücü; ileride çoklu araç, kapasite ve saat aralığını da destekler |
| Mesafe (Faz 1) | Haversine, küçük bir fonksiyon | Harici servis gerekmez |
| Mesafe (Faz 4) | OSRM, Docker ile yerelde | Ücretsiz, OpenStreetMap tabanlı gerçek yol mesafesi |
| Frontend | React + TypeScript + Vite | Tek ekranlı uygulama; sunucu tarafı render gerekmez |
| Harita | Leaflet (`react-leaflet`) + OpenStreetMap | Ücretsiz, API anahtarı gerektirmez |
| Yayınlama | Docker Compose; frontend nginx ile sunulur | Tek komutla frontend ve backend birlikte açılır |
| Test | Backend: pytest + httpx; frontend: Vitest | Standart |

Notlar:
- Next.js yerine Vite seçildi: Leaflet yalnızca tarayıcıda çalışır, Next.js'te SSR'ı kapatmak gerekir ve burada SSR'ın faydası yok. İleride çok sayfalı bir panele dönüşürse yeniden değerlendirilir.
- Asıl çalışma ortamı Docker'dır. Yerel kurulum yalnızca geliştirme ve test kolaylığı içindir.
- Makinede `py` varsayılanı 3.14'tür. Sanal ortamı açıkça 3.12 ile kur: `py -3.12 -m venv .venv`
- TSP algoritmasını elle yazma, OR-Tools kullan.
- Sürümleri sabitle: backend'de `requirements.txt`, frontend'de `package-lock.json`.

## 3. Mimari

```
Tarayıcı -> http://localhost:3000
              |
        [frontend: nginx]  statik React dosyaları
              |  /api/* isteklerini iletir
        [backend: FastAPI :8000]
              |
        doğrulama -> mesafe matrisi (NxN) -> çözücü (sıra) -> yanıt
                     haversine | osrm | (ileride) trafik
```

```
test/
  docker-compose.yml
  README.md
  backend/
    Dockerfile
    .dockerignore
    requirements.txt
    app/
      main.py            # FastAPI uygulaması, endpoint'ler
      models.py          # Pydantic istek/yanıt modelleri
      distance.py        # DistanceProvider arayüzü + HaversineProvider
      solver.py          # solve_tsp(matrix, time_limit) -> sıra
      maps_links.py      # Google Maps link üretimi
    tests/
  frontend/
    Dockerfile           # aşama 1: node ile build, aşama 2: nginx
    .dockerignore
    nginx.conf           # statik dosyalar + /api proxy
    vite.config.ts       # geliştirmede /api -> localhost:8000 proxy
    src/
      App.tsx
      api.ts             # backend çağrıları ve tipler
      parsePoints.ts     # yapıştırılan metni noktalara çevirir
      components/        # PointInput, PointList, RouteMap, RouteResult
```

Kurallar:
- `solver.py` koordinat bilmez, yalnızca maliyet matrisi alır. Böylece yol mesafesi veya trafik süresi geldiğinde çözücü değişmez.
- Matris **asimetrik olabilir** varsay (A->B ile B->A farklı; tek yönler). Simetriye dayanan kısayol kullanma.
- İndeks 0 her zaman base'dir.
- Rota hesabı yalnızca backend'dedir; frontend girdi alır ve sonucu gösterir.
- Tarayıcı backend'e hep göreli `/api/...` yoluyla gider. Tek adres kullanıldığı için CORS ayarı gerekmez ve frontend koduna backend adresi gömülmez.

## 4. API sözleşmesi

### `POST /api/optimize`

İstek:
```json
{
  "base": {"lat": 41.0082, "lng": 28.9784, "name": "Depo"},
  "stops": [
    {"id": "P1", "lat": 41.0369, "lng": 28.9850, "name": "Taksim"},
    {"id": "P2", "lat": 41.0422, "lng": 29.0083, "name": "Beşiktaş"}
  ]
}
```

Yanıt (değerler yalnızca biçimi gösterir):
```json
{
  "ordered_stops": [
    {"order": 1, "id": "P1", "name": "Taksim", "lat": 41.0369, "lng": 28.9850, "leg_distance_m": 3200}
  ],
  "return_leg_distance_m": 4500,
  "total_distance_m": 9800,
  "input_order_distance_m": 12400,
  "distance_type": "haversine",
  "google_maps_urls": ["https://www.google.com/maps/dir/?api=1&..."]
}
```

`input_order_distance_m`, noktalar verildiği sırayla gezilseydi oluşacak mesafedir; kazancı gösterir.

Doğrulama:
- `lat` -90..90, `lng` -180..180 aralığında olmalı.
- En az 1, en fazla 200 durak.
- `id` opsiyonel; verilmezse `P1, P2...` üretilir. Tekrarlanan `id` 422 döner.
- Aynı koordinattaki farklı paketler geçerlidir (aynı bina); hata verme, atma.

### `GET /api/health`
`{"status": "ok"}`

## 5. Fazlar

### Faz 0: İskelet ve Docker
- [ ] `git init`, `.gitignore`, bölüm 3'teki klasör yapısı
- [ ] Backend: FastAPI ve `/api/health`; imaj `python:3.12-slim` (Alpine kullanma, OR-Tools için hazır paket sorunu çıkarabilir)
- [ ] Frontend: Vite React TypeScript iskeleti; `/api/health` sonucunu gösteren geçici sayfa
- [ ] Frontend Dockerfile: iki aşamalı (Node ile `npm ci` + build, ardından nginx)
- [ ] `nginx.conf`: `/api/` isteklerini `http://backend:8000` adresine iletir
- [ ] `docker-compose.yml`:
  - `frontend`: `127.0.0.1:3000` -> 80
  - `backend`: `127.0.0.1:8000` -> 8000 (`/docs` için), `/api/health` ile healthcheck
  - `frontend`, `backend` sağlıklı olunca başlar (`depends_on: condition: service_healthy`)
- [ ] pytest ve Vitest çalışır durumda

**Kabul:** `docker compose up --build` sonrası `http://localhost:3000` açılıyor ve backend'den gelen durumu gösteriyor; `http://localhost:8000/docs` görünüyor.

### Faz 1: Optimizasyon çekirdeği
- [ ] `HaversineProvider`: metre cinsinden, **tam sayıya yuvarlanmış** NxN matris (OR-Tools tam sayı maliyet ister)
- [ ] `solve_tsp`: 1 araç, depo = 0
  - İlk çözüm: `PATH_CHEAPEST_ARC`
  - İyileştirme: `GUIDED_LOCAL_SEARCH`
  - Süre sınırı: 10 durağa kadar 1 sn, 50'ye kadar 3 sn, 200'e kadar 10 sn. Bu yöntem süreyi sonuna kadar kullanır, sınır verilmezse durmaz.
- [ ] 1 durak için çözücüyü çağırmadan sonuç dön
- [ ] Çözüm bulunamazsa anlaşılır bir hata üret

OR-Tools Routing sezgiseldir: pratikte çok iyi sonuç verir ama en kısa olduğunu matematiksel olarak kanıtlamaz. README'de "garantili optimum" yazma.

**Kabul (testler):**
- Haversine, bilinen bir mesafeyle %1 içinde uyuşuyor.
- 8 duraklık, sabit seed'li en az 20 rastgele örnekte toplam mesafe, tüm permütasyonların denenmesiyle bulunan optimuma eşit.
- Çember üzerine dizilip karıştırılmış noktalarda çember sırası (herhangi bir yönde) bulunuyor.
- Asimetrik bir matriste de kaba kuvvet sonucu yakalanıyor.
- Her durak tam bir kez geçiyor; tur base'de başlayıp bitiyor.
- 1 durak, 2 durak ve aynı koordinatlı duraklar çalışıyor.

### Faz 2: API
- [ ] `POST /api/optimize` ve bölüm 4'teki doğrulamalar
- [ ] Endpoint'i normal `def` olarak yaz; çözücü CPU'yu meşgul eder, `async def` içinde sunucuyu kilitler
- [ ] Google Maps linkleri: ara nokta sınırı var (mobil tarayıcıda 3, diğerlerinde 9). Rotayı parçalara böl; her parça öncekinin bittiği noktadan başlasın. Varsayılan parça boyutu 9 ara nokta, ayarlanabilir olsun

**Kabul:** Bacak mesafelerinin toplamı `total_distance_m` değerine eşit; geçersiz girdiler 422 dönüyor; linkler sırayla açıldığında tüm tur kapsanıyor.

### Faz 3: Frontend (React)

Tek ekran: solda nokta girişi ve sonuç, sağda harita. Telefonda alt alta dizilir.

**Nokta girişi**
- [ ] Haritaya tıklayarak ekleme: ilk tıklama base, sonrakiler durak
- [ ] Toplu yapıştırma: her satırda `41.0082, 28.9784` veya `41.0082, 28.9784, Müşteri adı` (Google Maps'ten kopyalanan biçim). Liste boşsa ilk satır base olur
- [ ] Hatalı satırı numarasıyla göster, sessizce atlama
- [ ] Nokta listesi: ad düzenleme, silme, başka bir noktayı base yapma, tümünü temizleme
- [ ] Noktaları `localStorage` içinde sakla; sayfa yenilenince kaybolmasın

**Rota gösterimi**
- [ ] "Rotayı hesapla" düğmesi `POST /api/optimize` çağırır; en az 1 base ve 1 durak yoksa pasif
- [ ] Hesaplama sürerken yükleniyor durumu (10 saniyeyi bulabilir); çift gönderimi engelle
- [ ] Haritada base için ayrı işaret, duraklarda teslimat sıra numarası, base'e dönen kapalı rota çizgisi ve gidiş yönü
- [ ] Harita tüm noktaları gösterecek şekilde otomatik yakınlaşır
- [ ] Sıralı teslimat listesi: ad, bacak mesafesi; toplam km ve girilen sıraya göre kazanç. Listede seçilen durak haritada vurgulanır
- [ ] Google Maps linkleri
- [ ] Noktalar değişince eski rotayı kaldır; güncel olmayan sonuç ekranda kalmasın
- [ ] Doğrulama hatası ve backend'e ulaşılamama durumunda anlaşılır Türkçe mesaj

Notlar:
- Bu fazda çizgi noktalar arasında **düzdür**, sokakları izlemez. Ekranda "kuş uçuşu" olduğunu belirt. Yolu izleyen çizim Faz 4'te gelir.
- OpenStreetMap atıf yazısını haritadan kaldırma.
- Leaflet CSS'ini içe aktar ve harita kapsayıcısına yükseklik ver; yoksa harita görünmez. Varsayılan işaret ikonları Vite build'inde kırılabilir, `divIcon` kullan.

**Kabul:**
- `docker compose up --build` ile açılan ekranda 15 nokta yapıştırılıp hesaplandığında harita ve liste aynı sırayı gösteriyor.
- `parsePoints` testleri geçiyor: adlı, adsız, boş, hatalı ve aralık dışı satırlar.
- Backend durdurulduğunda hata mesajı görünüyor, girilen noktalar kaybolmuyor.
- Telefon genişliğinde kullanılabiliyor.

---
**İlk teslimat burada biter. Kullanıcı gerçek noktalarla dener.**
---

### Faz 4: Gerçek yol mesafesi (trafikten önce önerilir)
- [ ] Geofabrik'ten Türkiye OSM verisi; OSRM'i `docker-compose.yml` içine üçüncü servis (`osrm`) olarak ekle. Veri hazırlama adımını README'ye yaz, veriyi git'e ekleme. Veri işleme bellek ister; yetmezse daha küçük bir bölge kesiti kullan
- [ ] `OsrmProvider`: `/table/v1/driving` ile `annotations=distance,duration`
- [ ] OSRM koordinat sırası **lng,lat**'tır, bizimkinin tersi. Bunun için test yaz
- [ ] Varsayılan tablo sınırı 100 koordinattır; 200 durak için `--max-table-size` artır
- [ ] İsteğe `distance_type: haversine | osrm` ve `optimize_for: distance | duration` ekle
- [ ] Ulaşılamayan (null) noktaları kullanıcıya bildir
- [ ] OSRM kapalıysa açık hata ver; sessizce kuş uçuşuna dönme
- [ ] Backend `/route` ile gerçek yol geometrisini alıp yanıta eklesin; frontend düz çizgi yerine bunu çizsin
- [ ] Frontend'e mesafe türü ve mesafe/süre seçimi ekle

Herkese açık OSRM demo sunucusunu üretimde kullanma: kullanım kısıtı vardır ve müşteri konumlarını dışarı gönderir.

**Kabul:** Boğaz'ın iki yakasına dağılmış noktalarda rota gereksiz karşıya geçiş yapmıyor.

### Faz 5: Trafik ve alternatif rotalar
- [ ] Trafik verili sağlayıcı seçimi (Google Routes, TomTom, HERE vb.); fiyat ve sınırları o gün kontrol et. Matris ücreti genelde N×N ile büyür
- [ ] `TrafficProvider`: maliyet = trafikli süre
- [ ] Birkaç alternatif sıra ve süre karşılaştırması
- [ ] Yoldayken kalan duraklar için yeniden hesaplama (başlangıç = güncel konum, bitiş = base)

### Faz 6: İhtiyaca göre
Saat aralıkları, birden fazla araç ve kapasite, adresten koordinat bulma, rota geçmişi, teslim edildi işaretleme.

## 6. Varsayımlar (yanlışsa kullanıcı düzeltsin)

1. Tek araç, tek sürücü.
2. Bir turda en fazla 200 durak.
3. Teslimatlarda saat veya öncelik şartı yok.
4. Tüm paketler tek seferde araca sığıyor.
5. Uygulama kullanıcının bilgisayarında, Docker üzerinde çalışacak ve yalnızca o bilgisayardan erişilecek. Telefondan veya internetten erişilecekse önce kimlik doğrulama eklenmeli.

## 7. Kodlama modeline başlangıç talimatı

> ROADMAP.md dosyasını oku. Faz 0-3'ü sırayla uygula. Her fazın sonunda testleri çalıştır, uygulamayı `docker compose up --build` ile ayağa kaldırıp kabul kriterlerini kontrol et ve sonucu bildir. Faz 4'e geçmeden dur.
