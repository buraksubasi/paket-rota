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

1. Koordinatları yapıştır (her satırda `41.0082, 28.9784` veya `41.0082, 28.9784, Ad`) ya da haritaya tıkla.
   Ondalık ayırıcı **nokta** olmalı. İlk nokta base'dir; listeden değiştirebilirsin.
2. "Rotayı hesapla"ya bas.
3. Teslimat sırasını haritada ve listede gör; istersen Google Maps linklerini aç.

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

- Backend: Render, `render.yaml` ile (https://paket-rota-api.onrender.com). `main`'e push edilince güncellenir.
- Frontend: Vercel. `cd frontend; vercel deploy --prod`. `frontend/vercel.json`, `/api/*` isteklerini Render'a iletir.
- Uygulamada giriş ekranı yoktur; adresi bilen herkes kullanabilir.
- Render'ın ücretsiz servisi boşta kalınca uyur; ilk istek yaklaşık 1 dakika sürebilir.
