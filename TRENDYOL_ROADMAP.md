# Trendyol Go Yemek Sipariş Entegrasyonu: Roadmap

Bu belge, kodlamayı yapacak model/geliştirici için yazıldı. Fazları sırayla uygula; kabul kriterleri sağlanmadan sonrakine geçme. İlk teslimat **Faz 0-4**'tür. Faz 5 ve sonrası kullanıcı onayıyla başlar.

Mevcut sistem `ROADMAP.md` ve `README.md` içinde anlatılıyor. API bilgileri 2026-12-30'da resmi dökümandan okundu.

## Durum (2026-12-30)

Faz 1-4 kodlandı; dökümandaki örnekler ve sahte bir Trendyol sunucusuyla denendi. **Faz 0 tamamlanmadı:** `.env` yoktu, gerçek hesapla hiçbir istek atılmadı. Bekleyenler: `python -m app.trendyol_check` çalıştırmak, bölüm 3'teki belirsizlikleri doğrulamak, siparişleri Trendyol paneliyle karşılaştırmak, Render/Vercel yayını.

## 1. Amaç ve kapsam

Restorana Trendyol Go Yemek'ten düşen siparişleri ve detaylarını uygulamada listelemek; seçilen siparişleri tek tıkla mevcut rota planlayıcıya aktarmak.

**İlk teslimatta var:** sipariş listesi, sipariş detayı, statü ve zaman filtresi, otomatik yenileme, giriş koruması, siparişleri seçip rotaya aktarma.

**İlk teslimatta yok:** sipariş kabul/hazır/iptal işlemleri, webhook, veritabanı, menü, iade. İlk teslimat Trendyol'a yalnızca `GET` atar; hiçbir siparişi değiştirmez.

## 2. Mimari

```
Tarayıcı --/api/orders--> FastAPI --Basic Auth--> api.tgoapis.com
  (20 sn'de bir)          giriş kontrolü
                          10 sn önbellek
                          sadeleştirme
```

| Karar | Seçim | Neden |
|---|---|---|
| Trendyol çağrısı | Yalnızca backend | API anahtarı tarayıcıya hiç gitmemeli |
| Güncelleme | Polling | Webhook, HTTPS ve sürekli ayakta sunucu ister; Render'ın ücretsiz servisi uyuyor |
| Saklama | Yok, bellekte kısa önbellek | Listeyi Trendyol'dan her an çekebiliyoruz; müşteri verisi saklamamak daha güvenli |
| Giriş | Tek ortak parola + imzalı HttpOnly çerez | Tek restoran için yeterli |
| HTTP istemcisi | `httpx` | Testlerde sahte yanıt vermek kolay (`MockTransport`) |

**Giriş zorunlu:** Uygulama şu an internette ve girişsiz. Siparişlerde müşteri adı, adresi ve konumu var. Sipariş uçları koruma olmadan yayına çıkmamalı. Render adresi doğrudan erişilebilir olduğu için kontrol frontend'de değil backend'de yapılır.

## 3. Trendyol API özeti

| | Canlı | Test |
|---|---|---|
| Kök adres | `https://api.tgoapis.com/integrator` | `https://stageapi.tgoapis.com/integrator` |
| IP izni | Gerekmez | Gerekir (izin yoksa 503) |
| Anahtarlar | Canlı panel | Ayrı, test panelinden |

**Servisler**
- Siparişler: `GET /order/meal/suppliers/{supplierId}/packages`
- Tek sipariş: `GET /order/meal/suppliers/{supplierId}/packages/{packageId}` (ilk teslimatta gerekmez; liste tüm detayları içerir)
- Restoranlar/şubeler: `GET /store/meal/suppliers/{supplierId}/stores`

**Header'lar**
- `Authorization: Basic base64(API_KEY:API_SECRET)`
- `User-Agent: "{supplierId} - SelfIntegration"` (yoksa 403)
- `x-agentname`: entegratör adı, zorunlu. Değer olarak `SelfIntegration` dene
- `x-executor-user`: işlemi yapanın e-postası, zorunlu

**Sorgu parametreleri** (hepsi opsiyonel)
- `storeId`
- `packageStatuses`: virgülle ayrılır, ör. `Created,Picking`
- `packageModificationStartDate`, `packageModificationEndDate`: epoch **milisaniye**, oluşturma değil **güncellenme** zamanı
- `page`: örnek yanıtta 0'dan başlıyor. `size`: en fazla 50

**Limit:** aynı uca 10 saniyede en fazla 50 istek, aşılırsa 429.

**Statüler:** `Created` Yeni · `Picking` Hazırlanıyor · `Invoiced` Hazır · `Shipped` Yolda · `Delivered` Teslim edildi · `Cancelled` İptal (restoran dışı) · `UnSupplied` İptal (restoran)

### Dikkat edilecek noktalar

1. **Teslimat modeli adresi belirler.** `deliveryType: "STORE"` (Model 1, kendi kuryen) gerçek adres ve koordinat getirir. `"GO"` (Model 2, Trendyol kuryesi) ve gel-al siparişlerinde adres alanları gerçek değildir: `"TGO Yemek"` / `"Trendyol Yemek"` gibi yer tutucu metin gelir, **`latitude`/`longitude` dahil**. Sayıya çevrilemeyen koordinat `null` olmalı, uygulama çökmemeli.
2. Gel-al siparişte (`storePickupSelected: true`) Model 2 restoranda bile `deliveryType` `STORE` gelir. Önce `storePickupSelected` kontrol edilmeli.
3. Model 1'de de `apartmentNumber`, `floor`, `doorNumber` yer tutucu gelir (örnekte `"2TGO Yemek"` bile var). Gerçek adres `address1` içindedir; parçalama, olduğu gibi göster. `address2` ve `addressDescription` (tarif) ayrıca gösterilir.
4. **Adet alanı yok.** Adet = `lines[].items` içinde `isCancelled: false` olanların sayısı. Webhook örneğindeki `quantity` bu serviste yok.
5. **Satır fiyatına seçenekler dahil.** Dökümandaki iki örnekte de `totalPrice = Σ(price × items sayısı)` tutuyor. `modifierProducts` fiyatlarını tekrar ekleme. Genel toplam için hep `totalPrice` göster.
6. `modifierProducts` iç içe olabilir (menü > ürün > seçenek); özyinelemeli işle. `extraIngredients` / `removedIngredients` mutfak için kritiktir, belirgin göster. Örneklerde bu listeler boş; eleman biçimi test siparişi şemasına göre `{id, name, price}` olmalı, gerçek veride doğrula.
7. Ödeme: `PAY_WITH_CARD` online; `mealCard` doluysa yemek kartı; `PAY_WITH_ON_DELIVERY` kapıda ödeme, türü `onDelivery.paymentType` içinde (`CASH`, `CARD`, `SODEXO_CARD`...). Kapıda ödeme belirgin görünmeli.
8. **Uber Eats geçişi:** 2026 sonuna kadar yalnızca Bilecik'te; diğer şehirlerin tarihi açıklanmadı. Şimdiden dayanıklı yaz: `orderCode` 3 veya 5 karakter; telefon siparişe göre değişebilir; `address.pinCode` müşteriyi ararken tuşlanan koddur, uzunluğunu doğrulama; `uberPackageId` opsiyonel; `appName` `UberEats` olabilir; sipariş kendiliğinden `Invoiced` olabilir; `customer.id` ile eşleştirme yapma.
9. Bilinmeyen statü, ödeme türü veya yeni alan hata vermemeli; ham değeri göster.
10. Hata gövdesi her zaman JSON değil (404 düz metin olabilir).

### Dökümanda olmayan, Faz 0'da doğrulanacaklar
- Tarih verilmezse varsayılan aralık ve izin verilen en geniş aralık
- Sonuçların sıralaması (sıralamayı kendimiz yap)

## 4. Bizim API

`GET /api/orders?hours=24&status=active`
- `hours`: 24 (varsayılan), 72, 168
- `status`: `active` (Created, Picking, Invoiced, Shipped) | `all`

```json
{
  "fetched_at": 1783520443000,
  "orders": [{
    "id": "4dc2e957...",
    "code": "1E1",
    "order_number": "1199521762",
    "status": "Created",
    "delivery": "own_courier",
    "created_at": 1783520347138,
    "customer_name": "Oms M",
    "note": "Servis İstiyorum",
    "phone": "0212 365 34 03",
    "pin_code": "673985557",
    "address": {"text": "Gündoğdu Koleji Yanı", "detail": "İş Adresi", "directions": "Kadıköy - ISA2",
                "district": "Kadıköy", "neighborhood": "Caferağa", "lat": 36.983687, "lng": 35.3272959},
    "payment": {"type": "PAY_WITH_CARD", "on_delivery": null, "meal_card": null},
    "total": 602.7,
    "delivery_fee": 15.99,
    "eta": "15 - 36 dk",
    "app": "Trendyol",
    "is_test": false,
    "cancel_reason": null,
    "lines": [{"name": "Big King Menü", "quantity": 2, "cancelled_quantity": 0, "unit_price": 145,
               "options": [{"name": "Big King", "price": 0, "options": [], "extras": [], "removed": []}],
               "extras": [], "removed": []}]
  }]
}
```

- `delivery`: `own_courier` | `trendyol_courier` | `pickup`. Son ikisinde `address` `null` döner.
- Müşteri e-postası ve kimliği yanıta konmaz; ihtiyaç yok.
- Tutarlar TL'dir.

`GET /api/stores`: rota başlangıcı için şubeler, `[{"id": 153, "name": "Restoran", "lat": 41.0, "lng": 29.0}]`. Oturum ister; seyrek değiştiği için 1 saat önbelleklenir. Konumu okunamayan şubede `lat`/`lng` `null` döner.

Siparişe `store_id` de eklenir (hangi şubeden çıkacağını bilmek için).

Giriş: `POST /api/login` `{password}`, `POST /api/logout`. Oturum yoksa `/api/orders` ve `/api/stores` 401 döner.

**Hata eşlemesi** (frontend `detail` metnini gösterir)

| Trendyol | Bizim yanıt | Mesaj |
|---|---|---|
| Ayar eksik | 503 | Trendyol bağlantısı ayarlanmamış |
| 401 | 502 | API bilgileri hatalı |
| 403 | 502 | Trendyol erişimi reddetti |
| 429 | 503 | İstek sınırı aşıldı, birazdan denenecek |
| 5xx, zaman aşımı | 502 | Trendyol'a ulaşılamıyor |

Trendyol'un 401'ini olduğu gibi iletme; frontend bunu "oturum bitti" sanır.

## 5. Ortam değişkenleri

| Ad | Açıklama |
|---|---|
| `TGO_SUPPLIER_ID` | Satıcı ID |
| `TGO_API_KEY`, `TGO_API_SECRET` | Entegrasyon bilgileri |
| `TGO_EXECUTOR_EMAIL` | `x-executor-user` değeri |
| `TGO_STORE_ID` | Opsiyonel, tek şube için |
| `TGO_BASE_URL` | Varsayılan canlı adres |
| `APP_PASSWORD` | Uygulama giriş parolası |
| `SESSION_SECRET` | Çerez imzası, uzun ve rastgele |

- Yerelde kökteki `.env` (zaten `.gitignore` içinde). `.env.example` yalnızca boş değerlerle eklenir. `docker-compose.yml` bunları backend'e iletir.
- Yayında Render panelinden girilir; `render.yaml` içinde `sync: false` ile tanımlanır. Vercel'e hiçbiri girilmez.
- Anahtarlar, `Authorization` header'ı ve müşteri verisi loglanmaz.

## 6. Fazlar

### Faz 0: Bağlantı kontrolü
**Kullanıcıdan gerekenler:** Satıcı Paneli > Hesap Bilgilerim > Entegrasyon Bilgileri'nden üç değer, `.env` dosyasına yazılır. **Sohbete yapıştırılmaz.**

- [ ] `.env.example` ve ayarların okunması
- [ ] Küçük bir komut satırı kontrolü (`python -m app.trendyol_check`): şubeleri ve son 24 saatin sipariş sayısını yazar; kişisel veri yazmaz
- [ ] Bölüm 3'teki belirsizlikleri gerçek yanıtla doğrula, bu belgeyi güncelle
- [ ] Restoranın `deliveryType` değerini not et (`STORE` / `GO`); Faz 4'ün değerini bu belirler: `GO` ise müşteri konumu gelmez ve siparişler rotaya aktarılamaz; Faz 4'e başlamadan kullanıcıya bildir

Test ortamı IP izni ve 0850 210 7555 üzerinden talep gerektiriyor. Bu yüzden canlı ortama salt okunur `GET` ile başlanır; test ortamı Faz 5 için gerekir.

**Kabul:** Komut canlı anahtarlarla 200 alıyor. Anahtar yoksa Faz 1 dökümandaki örneklerle yine ilerleyebilir, ancak Faz 0 tamamlanmadan entegrasyon "çalışıyor" sayılmaz.

### Faz 1: Backend sipariş servisi
- [ ] `backend/app/trendyol.py`: istemci (header'lar, 10 sn zaman aşımı, tüm sayfaları dolaşma, `id` ile tekrar ayıklama, sayfa üst sınırı; sınır aşılırsa sessizce kesme, bildir)
- [ ] `backend/app/orders.py`: Trendyol JSON'unu bölüm 4'teki modele çeviren saf fonksiyonlar
- [ ] `GET /api/orders`: yeniden eskiye sıralı; 10 sn önbellek, aynı anda gelen istekler tek Trendyol çağrısı yapar
- [ ] `httpx`'i `requirements.txt` içine sabit sürümle ekle

**Kabul (testler, gerçek ağa çıkmadan):** Dökümandaki Model 1 ve Model 2 örnekleri doğru çevriliyor; gel-al, iptal edilmiş ürün, iç içe seçenek, kapıda ödeme, bilinmeyen statü, çok sayfa, 401/403/429/5xx/zaman aşımı ve JSON olmayan hata gövdesi kapsanıyor. Mevcut testler geçiyor.

### Faz 2: Giriş koruması
- [ ] `/api/login`, `/api/logout`, imzalı çerez (`HttpOnly`, `Secure`, `SameSite=Lax`, süreli; yerelde http için `Secure` ayarlanabilir)
- [ ] Parola sabit süreli karşılaştırma; basit deneme sınırı
- [ ] `APP_PASSWORD` veya `SESSION_SECRET` boşsa `/api/orders` kapalı kalır
- [ ] Rota hesaplama bugünkü gibi girişsiz çalışmaya devam eder

**Kabul:** Çerezsiz, bozuk çerezli ve süresi geçmiş istekler 401 alıyor; giriş Vercel yönlendirmesi üzerinden de çalışıyor.

### Faz 3: Frontend
- [ ] Üstte iki sekme: **Siparişler** ve **Rota**. Mevcut rota ekranı aynen korunur
- [ ] Giriş ekranı
- [ ] Liste: sipariş kodu, saat, statü, teslimat türü, ürün özeti, tutar, kapıda ödeme etiketi
- [ ] Detay: ürünler ve seçenekler, eklenen/çıkarılan malzemeler, müşteri notu, adres, telefon ve "aradıktan sonra tuşlanacak kod", ödeme, tutar, iptal nedeni
- [ ] Filtre: aktif / tümü ve zaman aralığı
- [ ] Sekme görünürken 20 saniyede bir yenileme, elle yenileme, "son güncelleme" saati
- [ ] Yenileme hata verirse eski liste ekranda kalır ve güncel olmadığı açıkça yazılır
- [ ] Yeni sipariş görsel olarak vurgulanır
- [ ] Sipariş verisi `localStorage`'a yazılmaz

**Kabul:** Canlı hesaptaki siparişler Trendyol paneliyle karşılaştırılıyor; adet, ürün, tutar ve statü aynı. Telefon genişliğinde kullanılabiliyor. README güncel; Render ve Vercel'de çalışıyor.

### Faz 4: Siparişleri seçip rotaya aktarma

**Hedef akış:** Siparişler sekmesi > siparişleri işaretle > "Rota oluştur" > Rota sekmesi açılır, hesaplama kendiliğinden başlar. Koordinat kopyalama yok.

**Seçim (Siparişler sekmesi)**
- [ ] Solda sipariş listesi, sağda siparişlerin haritası. Telefonda alt alta
- [ ] Hem listedeki kutudan hem haritadaki işaretten seçilir; ikisi aynı seçimi gösterir
- [ ] "Hazır olanları seç" (`Invoiced`), "Uygun olanların tümünü seç" ve "Seçimi temizle"
- [ ] Yalnızca uygun siparişler seçilebilir: `delivery: own_courier`, geçerli koordinat, statü `Created`, `Picking` veya `Invoiced`. Diğerlerinde kutu pasiftir ve nedeni yazar: "Trendyol kuryesi", "Gel-al", "Konum yok", "Yolda"
- [ ] Otomatik yenilemede seçim korunur. Seçiliyken iptal olan veya uygunluğunu yitiren sipariş seçimden çıkar ve kullanıcıya bildirilir
- [ ] Zaten rotada olan sipariş "Rotada" etiketi taşır
- [ ] Şubeye kuş uçuşu 20 km'den uzak siparişte "konumu kontrol et" uyarısı gösterilir (seçimi engellemez)

**Aktarma**
- [ ] Altta sabit çubuk: "5 sipariş seçildi" ve **Rota oluştur** (ana düğme), **Mevcut rotaya ekle** (rotada nokta varsa)
- [ ] *Rota oluştur*: noktaları seçilenlerle değiştirir. Elle girilmiş veya önceki duraklar silinecekse önce onay ister
- [ ] *Mevcut rotaya ekle*: base'i ve durakları korur, yalnızca yeni siparişleri ekler
- [ ] Base: siparişin şubesinin `/api/stores` konumu. Konum yoksa mevcut base kullanılır; o da yoksa kullanıcı haritadan seçer. Bir siparişi yanlışlıkla base yapma
- [ ] Farklı şubelerin siparişleri aynı rotaya konmaz; kullanıcı uyarılır
- [ ] 200 durak sınırı aşılırsa hiçbiri eklenmez, açık mesaj verilir
- [ ] Aktarma sonrası Rota sekmesine geçilir ve hesaplama otomatik başlar

**Rota sekmesinde**
- [ ] Teslimat listesinde sipariş koduna basınca detay açılır (adres, not, telefon ve arama kodu, kapıda ödeme tutarı); kurye için gerekli bilgi rotadan çıkmadan görülür
- [ ] Rotadaki sipariş sonradan iptal olursa uyarı ve "Rotadan çıkar" düğmesi gösterilir; durak kendiliğinden silinmez

**Mevcut koda dokunacak yerler**
- `frontend/src/App.tsx`: sekmeler. `addPoints` her noktaya `newId()` veriyor; siparişlerde `id` korunmalı, yoksa tekrar kontrolü çalışmaz. `calculate()` state'teki `points` değerini okuyor; aktarmadan hemen sonra çağrılırsa **eski noktalarla hesaplar**, bu yüzden nokta listesini parametre almalı
- Durak `id`'si = sipariş `id`'si. 64 karakter, `backend/app/models.py` sınırına tam sığar
- Nokta adı yalnızca sipariş kodu, ör. `#1E1`. Noktalar `localStorage`'da saklanıyor; müşteri adı, adresi ve telefonu oraya yazılmaz. Detaylar bellekteki sipariş listesinden `id` ile bulunur
- Uygunluk ve aktarma kuralları saf fonksiyonlar olarak `frontend/src/orderPoints.ts` içinde; Vitest ile test edilir
- Çözücü ve `/api/optimize` değişmez

**Kabul:**
- 5 sipariş seçilip en fazla iki tıkla rota hesaplanıyor; başlangıç restoran, duraklar seçilen siparişler.
- Testler: uygun olmayan sipariş türleri, tekrar ekleme, base seçimi, farklı şube, 200 sınırı, yenilemede seçimin korunması.
- Aktarmadan sonra gönderilen `/api/optimize` isteği yeni noktaları içeriyor.
- `localStorage` içinde kişisel veri yok.
- Koordinat yapıştırma ve haritaya tıklama eskisi gibi çalışıyor.

---
**İlk teslimat burada biter.**
---

### Faz 5: Sipariş işlemleri
Canlı siparişi değiştirir; önce test ortamında denenmeli, her işlemde onay istenmeli.
- [ ] Kabul `PUT .../packages/picked`, hazır `PUT .../packages/invoiced`, iptal `PUT .../packages/unsupplied` (neden kodu ve `packageItemId` listesi)
- [ ] Yalnızca kendi kuryen: `PUT .../packages/{id}/manual-shipped` ve `/manual-delivered`

### Faz 6: Anlık bildirim ve geçmiş
- [ ] Uyumayan sunucu + veritabanı + webhook. Webhook yalnızca `200` kabul eder, dakikada bir en fazla 3 kez dener, aynı olayı tekrar gönderebilir; polling yedek olarak kalmalı
- [ ] Sesli uyarı, geçmiş ve ciro raporu. Kişisel veri saklanacağı için KVKK ve silme süresi önce kararlaştırılmalı

## 7. Riskler

- Render'ın ücretsiz servisi uyuduğunda ilk açılış yaklaşık 1 dakika sürer. Açık ekran polling ile sunucuyu uyanık tutar, ama ekran kapalıyken sipariş uyarısı gelmez. Bu ekran, sipariş kaçırmamak için tek kaynak olarak kullanılmamalı; Trendyol paneli açık kalmalı.
- Restoranın başka bir entegratörü (POS) varsa salt okuma onu etkilemez; Faz 5'te statüler çakışabilir.

## 8. Kaynaklar

Kök: `https://developers.tgoapps.com/docs/`. Sayfalar JavaScript ile oluşuyor; düz istekle içerik görünmez, tarayıcıyla açılmalı.
- `trendyol-go-yemek-entegrasyonu/siparis-entegrasyonu/ymk-siparis-paketlerini.cekme`
- `trendyol-go-yemek-entegrasyonu/siparis-entegrasyonu/ymk-paket-modelleri` (statü ve iptal kodları)
- `trendyol-go-yemek-entegrasyonu/restoran-entegrasyonu/ymk-restoranlarin-bilgilerinin-alinmasi`
- `authorization`, `canli-test-ortam-bilgileri`
- `uber-eats-gecisi/ymk-uber-eats-gecisi-degisiklikleri`

## 9. Kodlama modeline başlangıç talimatı

> TRENDYOL_ROADMAP.md dosyasını oku. Faz 0-4'ü sırayla uygula. Her fazın sonunda testleri çalıştır, kabul kriterlerini kontrol et ve sonucu bildir. Trendyol'a yalnızca GET isteği at. Anahtarları sohbette isteme, `.env` dosyasından oku. Faz 5'e geçmeden dur.
