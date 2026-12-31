# Paket Rota Planlayıcı

Base noktasından çıkıp tüm teslimat noktalarına uğrayan ve base'e dönen kısa bir tur hesaplar.

## Çalıştırma

Docker Desktop açıkken proje klasöründe:

```
docker compose up --build
```

- Uygulama: http://localhost:3000
- API belgesi: http://localhost:8000/docs
- Durdurma: `docker compose down`

## Kullanım

1. Haritaya tıklayarak nokta ekle ya da siparişleri Siparişler sekmesinden aktar.
   İlk nokta base'dir; listeden değiştirebilirsin.
2. Rota her değişiklikte kendiliğinden hesaplanır.
3. Teslimat sırasını haritada ve listede gör; istersen Google Maps linklerini aç.

## Trendyol Go Yemek siparişleri

"Siparişler" sekmesi Trendyol'daki siparişleri listeler (20 saniyede bir yenilenir). Siparişleri seçip
**Rota oluştur** ile rota planlayıcıya aktarabilirsiniz. Uygulama Trendyol'da hiçbir şeyi değiştirmez.

Başlangıç noktasını sabitlemek için `.env` içine `BASE_LOCATION=enlem, boylam` (isteğe bağlı `BASE_NAME`)
yazıp `docker compose up -d` çalıştırın; kod değişikliği gerekmez.

1. `.env.example` dosyasını `.env` adıyla kopyalayıp doldurun.
2. Bağlantıyı kontrol edin: `cd backend; ..\.venv\Scripts\python -m app.trendyol_check`
3. Uygulamayı başlatın ve Siparişler sekmesinde `APP_PASSWORD` ile giriş yapın.

- Rotaya yalnızca kendi kuryenizle giden, konumu olan ve henüz yola çıkmamış siparişler aktarılır.
- Restorana 20 km'den uzak konumlar "konumu kontrol et" uyarısı alır.
- Sipariş verisi diske yazılmaz. Rotaya aktarılan noktalar (sipariş kodu ve müşteri konumu) tarayıcıda
  saklanır; işiniz bitince "Tümünü temizle" kullanın.
- Ekran kapalıyken yeni sipariş uyarısı gelmez; Trendyol paneli açık kalmalı.

## Öncelikli duraklar

Çok bekleyen siparişleri önce teslim etmek için durakta **Öne al** (Siparişler sekmesinde **Öncelik**) düğmesine
basın. Öncelikli duraklar verdiğiniz sırayla gezilir, kalanlar son öncelikli duraktan başlayarak optimize edilir.
Sıra **Teslimat sırası** listesinden ⠿ ile sürüklenerek değiştirilir (bırakılan durak ve üstündekiler sabitlenir),
✕ önceliği kaldırır.
Siparişlerde bekleme süresi gösterilir; 30 dakikayı geçenler kırmızıdır.

## Sınırlar

- Mesafeler **kuş uçuşudur**; tek yönler, köprüler ve deniz hesaba katılmaz (roadmap Faz 4).
- Sıralama OR-Tools'un sezgisel araması ile bulunur: pratikte çok iyidir, en kısa olduğu kanıtlanmış değildir.
- En fazla 200 durak. Hesaplama 1-10 saniye sürer.
- Google Maps linkleri 9 ara noktalık parçalara bölünür. Mobil tarayıcı 3 ara noktayı destekler:
  `MAPS_WAYPOINTS=3` ortam değişkeniyle başlatılabilir.
- Harita karoları OpenStreetMap sunucularından gelir (internet gerekir).

## Geliştirme

```
py -3.12 -m venv .venv
.venv\Scripts\pip install -r backend\requirements-dev.txt
cd backend; ..\.venv\Scripts\python -m pytest
..\.venv\Scripts\python -m uvicorn app.main:app --reload

cd frontend; npm ci; npm test; npm run dev
```

## Yayın

- Önce backend (push), sonra frontend yayınlanmalı: eski backend öncelik bilgisini tanımaz.
- Backend: Render, `render.yaml` ile (https://paket-rota-api.onrender.com). `main`'e push edilince güncellenir.
- Frontend: Vercel, GitHub'daki `main` dalından derlenir. Kökteki `vercel.json` derlemeyi `frontend/` içinde yapar
  ve `/api/*` isteklerini Render'a iletir. Vercel'de Root Directory `frontend` yapılırsa `frontend/vercel.json` kullanılır.
- Rota planlayıcı girişsizdir; adresi bilen herkes kullanabilir. Siparişler parola ister.
- Trendyol bilgileri, `APP_PASSWORD` ve `SESSION_SECRET` Render panelinde "Environment" altına girilir
  (Vercel'e girilmez). `COOKIE_SECURE` yayında tanımlanmaz.
- Render'ın ücretsiz servisi boşta kalınca uyur; ilk istek yaklaşık 1 dakika sürebilir.
