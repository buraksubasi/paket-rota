# Öncelikli Duraklar: Roadmap

Bu belge, kodlamayı yapacak model/geliştirici için yazıldı. Fazları sırayla uygula; kabul kriterleri sağlanmadan sonrakine geçme. İlk teslimat **Faz 1-3**'tür.

## Durum (2026-12-30)

Faz 1-3 uygulandı; testler ve sahte Trendyol sunucusuyla tarayıcı denemesi geçti. Yayınlanmadı. Faz 4 bekliyor.

## 1. Amaç

Çok bekleyen siparişler, rota uzasa bile önce teslim edilebilmeli. Kullanıcı 1., 2., 3. gidilecek durağı kendisi belirler; kalan duraklar **son öncelikli duraktan başlayarak** optimize edilir.

```
Base -> 1. öncelik -> 2. öncelik -> [kalanlar: en kısa sıra] -> Base
        (sıra sabit)                (optimize edilir)
```

Kurallar:
- Öncelik yoksa sonuç bugünküyle aynıdır.
- Öncelikli durakların sırası asla değişmez, aralarına başka durak girmez (yol üstünde olsa bile).
- Tüm duraklar öncelikliyse optimizasyon yapılmaz; verilen sıra kullanılır.
- Tur yine base'de biter. Kalanlar sıralanırken base'e dönüş mesafesi de hesaba katılır.
- Önceliği kullanıcı verir. Sistem bekleme süresini gösterir ama kendiliğinden öncelik vermez.

**Kapsam dışı:** kuryenin canlı konumu, yoldayken yeniden hesaplama, teslim edildi işaretleme, saat aralığı, birden fazla kurye, sürükle-bırak.

## 2. Çözüm yöntemi

Öncelikli zincir sabit olduğu için yalnızca kalanlar çözülür. Bu, "son öncelikli duraktan başla, kalanları gez, base'de bitir" problemidir ve mevcut `solve_tsp` ile **değiştirilmeden** çözülür:

`L` = son öncelikli durak, `R` = kalan duraklar. Küçük bir matris kurulur; 0. düğüm hem çıkış (`L`) hem varıştır (`base`):

```
m[0][j] = matrix[L][R[j]]      # L'den çıkış
m[i][0] = matrix[R[i]][0]      # base'e dönüş
m[i][j] = matrix[R[i]][R[j]]
m[0][0] = 0
```

- Bu matris mesafeler kuş uçuşu olsa bile **asimetriktir**. `solve_tsp` bunu destekliyor ve testi var.
- Öncelik yoksa `L = base` olur ve matris bugünküyle aynıdır; ayrı bir kod yolu gerekmez.
- Süre sınırı kalan durak sayısına göre belirlenir; öncelik verildikçe hesap kısalır.

Reddedilen seçenekler: öncelikli mesafelere yapay ceza/indirim vermek (sırayı garanti etmez), OR-Tools'a sıra kısıtı eklemek (aynı sonuç için gereksiz karmaşık).

## 3. API

`POST /api/optimize` isteğine opsiyonel alan:

```json
{"base": {}, "stops": [], "priority_ids": ["P7", "P2"]}
```

- Sıralı `id` listesi; ilk eleman ilk gidilecek durak. Durak başına numara yerine liste kullanılır: boşluk veya çakışan numara oluşamaz.
- Varsayılan `[]`; eski istekler aynen çalışır.
- Bilinmeyen veya tekrarlanan `id` 422 döner. Kontrol, eksik `id`'ler üretildikten sonra yapılır.

Yanıtta her durağa `"priority": true|false` eklenir. Bacaklar, toplam ve Google Maps linkleri mevcut kodla, birleştirilmiş sıradan hesaplanır.

## 4. Fazlar

### Faz 1: Backend
- [ ] `backend/app/models.py`: `priority_ids`, doğrulama, `OrderedStop.priority`
- [ ] `backend/app/priority.py`: `solve_with_priority(matrix, priority)`; bölüm 2'deki matrisi kurar, `solve_tsp`'yi çağırır, tam sırayı döner
- [ ] `backend/app/main.py`: `optimize` bu fonksiyonu kullanır. `solver.py` değişmez

**Kabul (testler):**
- Rastgele örneklerde (simetrik ve asimetrik; 1, 2, 3 öncelik) sonuç, öncelikli başlangıç sabitken tüm permütasyonların en iyisine eşit.
- Öncelikli duraklar verilen sırayla başta; her durak tam bir kez geçiyor.
- Sınır durumları: öncelik yok, tek durak, hepsi öncelikli, bir tane kalan, aynı koordinatlı duraklar.
- Bilinmeyen/tekrarlanan `id` 422. Bacakların toplamı `total_distance_m`'ye eşit. Mevcut testler geçiyor.

### Faz 2: Rota sekmesi
- [ ] `frontend/src/priority.ts`: saf fonksiyonlar (ekle, çıkar, yukarı/aşağı taşı, var olmayan durakları ele), Vitest ile test edilir
- [ ] Öncelik, sıralı `id` listesi olarak `App.tsx` state'inde; `localStorage`'da ayrı anahtarda (yalnızca `id`, kişisel veri yok)
- [ ] "Rotayı hesapla"nın üstünde **Öncelikli duraklar** bölümü: `1. #A07`, `2. #A03`; her satırda ▲ ▼ ✕. Telefonda rahat basılır boyutta
- [ ] Nokta listesinde her durakta **Öne al** düğmesi; basılan durak sıranın sonuna eklenir (ilk basılan 1., ikinci 2.)
- [ ] Hesaplanmış teslimat listesinde de **Öne al**: rotaya bakıp "bu çok bekledi" denebilsin
- [ ] Öncelik değişince eski rota gizlenir; kullanıcı istediği kadar durağı işaretleyip bir kez "Rotayı hesapla"ya basar
- [ ] Haritada ve listede öncelikli duraklar farklı renkte
- [ ] Öncelik varken "Girilen sıraya göre kazanç" yazısı yerine "İlk N durak sizin sıranızla, kalanlar optimize edildi" yazar

**Mevcut kodda dikkat:**
- `keyOf(points)` yalnızca noktalara bakıyor. Öncelikler anahtara girmezse **öncelik değiştiği halde eski rota ekranda kalır**.
- `calculate(target)` önceliği de **parametre** almalı; aktarmadan hemen sonra state eskidir.
- Teslimat listesi, eski rota gizlenince kaybolur. Bu yüzden art arda işaretleme için asıl yer nokta listesidir; ona da bekleme süresi yazılmalı (Faz 3).
- Silinen, base yapılan veya temizlenen durak öncelikten düşmeli. Ayrı ayrı güncellemek yerine liste, mevcut duraklara göre süzülerek kullanılmalı.
- `applyBase` ilk noktayı kaldırabilir; aynı süzme bunu da kapsar.

**Kabul:** 6 durakta iki durak öne alınıp hesaplandığında harita, liste ve Google Maps linki bu iki durakla başlıyor; öncelik kaldırılınca rota normale dönüyor; sayfa yenilenince öncelik korunuyor; telefon genişliğinde kullanılabiliyor.

### Faz 3: Siparişler sekmesi ve bekleme süresi
- [ ] Her siparişte **bekleme süresi** ("42 dk"), `created_at`'ten; rotadaki duraklarda da görünür. Teslim edilen ve iptal edilenlerde gösterilmez
- [ ] Uzun bekleyenler renkle ayrılır (varsayılan eşik 30 dk, tek bir sabit olarak)
- [ ] Sıralama seçeneği: **En yeni** / **En çok bekleyen**
- [ ] Sipariş satırında **Öncelik** düğmesi: siparişi seçer ve sıra numarası verir (1, 2, 3...). Seçim kalkınca öncelik de kalkar, numaralar kayar
- [ ] *Rota oluştur*: öncelikler rotaya taşınır, eski öncelikler silinir
- [ ] *Mevcut rotaya ekle*: mevcut öncelikler korunur, yeniler sonlarına eklenir. Zaten rotada olan bir siparişe öncelik verilmişse o da eklenir; şu an `planTransfer` bu durumda "zaten rotada" diyerek durur
- [ ] Otomatik yenilemede öncelik korunur; seçimden düşen sipariş öncelikten de düşer

**Kabul:** Siparişler sekmesinde 5 sipariş seçilip ikisine öncelik verildiğinde, "Rota oluştur" sonrası gönderilen istekte `priority_ids` doğru sırada; rota bu ikisiyle başlıyor. Trendyol'a yeni istek türü eklenmiyor.

---
**İlk teslimat burada biter.**
---

### Faz 4: İhtiyaca göre
- [ ] "Bu öncelik rotayı 3,2 km uzatıyor" bilgisi. Rotanın ikinci kez, önceliksiz çözülmesini gerektirir; hesap süresi yaklaşık iki katına çıkar
- [ ] "En çok bekleyen N siparişi öne al" düğmesi
- [ ] Teslim edildi işaretleme ve kuryenin bulunduğu duraktan yeniden hesaplama

## 5. Varsayımlar (yanlışsa kullanıcı düzeltsin)

1. "Son bulunduğumuz nokta" = **son öncelikli durak**; kuryenin canlı GPS konumu değil.
2. Öncelikli sıra kesindir; yol üstündeki başka bir durak araya alınmaz.
3. Kurye tur sonunda restorana döner.
4. Bekleme süresi, siparişin Trendyol'da oluşturulduğu andan sayılır.
5. 30 dakikadan uzun bekleyen sipariş "uzun bekleyen" sayılır.

## 6. Yayın

Backend, frontend'den **önce** yayınlanmalı. Eski backend `priority_ids` alanını tanımaz ve **hata vermeden yok sayar**; kullanıcı önceliğin uygulandığını sanır. Önlem: frontend, yanıttaki `priority` alanı gönderdiği öncelikle uyuşmuyorsa hata göstermeli.

## 7. Kodlama modeline başlangıç talimatı

> ONCELIK_ROADMAP.md dosyasını oku. Faz 1-3'ü sırayla uygula. Her fazın sonunda testleri çalıştır, kabul kriterlerini kontrol et ve sonucu bildir. Öncelikli akışı tarayıcıda da dene. `.env` içindeki değerleri ekrana yazdırma. Commit ve push yapma. Faz 4'e geçmeden dur.
