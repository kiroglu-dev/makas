# Makas

Arabayla ve motosikletle trafikte makas atma ve serbest sürüş oyunu. Windows bilgisayarlarda ve ASUS ROG Ally'de çalışır.

**[Makas.exe dosyasını indir](https://github.com/kiroglu-dev/makas/releases/latest/download/Makas.exe)**

![Garaj](docs/garaj.jpg)

| | |
|---|---|
| ![Motorla gün batımı](docs/motor.jpg) | ![Sürücünün gözünden](docs/gidon.jpg) |
| ![Uludağ yolu](docs/uludag.jpg) | ![Osmangazi Köprüsü](docs/osmangazi.jpg) |

## Neler var

- 25 araba: her birinin kendi motor, şanzıman, ses ve sürüş ayarı
- 8 motosiklet: yatma, ön ve arka kaldırma, düşme, tulumlu sürücü, sürücünün gözünden kamera
- 12 harita: İstanbul, Anadolu, Almanya otoyolları, karlı Uludağ yolu ve boş otopark
- Birlikte oynama: aynı ağda 4 kişiye kadar, oda kurma, ortak trafik, 5 mod
- 6 mod: trafikte makas, iki dakika, bütün haritalarda serbest gezi, boş yol, kalkış, otoparkta gösteri
- Hava seçimi: gündüz, gün batımı, gece, yağmur, kar
- Atölye: motor yazılımı, egzoz, pop & bang, launch control
- Ekran kartına göre çözünürlüğünü kendi ayarlayan görüntü

## ROG Ally'ye kurulum

1. Ally'de Edge'i aç, yukarıdaki bağlantıdan `Makas.exe` dosyasını indir.
2. Dosyayı kalıcı bir klasöre taşı, örneğin `Belgeler\Makas`. Kurulum yok, tek dosya.
3. Çift tıkla. Dosya imzalı olmadığı için Windows ilk açılışta uyarı gösterebilir: **Ek bilgi**, sonra **Yine de çalıştır**.
4. Armoury Crate'te kumanda modunu **Gamepad** yap. Masaüstü modunda tetikler fare tuşu gibi çalışır. Ayarlar → Kontroller bölümü bastığın tuşları canlı gösterir.

Oyun Microsoft Edge ile kendi penceresinde açılır. İnternet gerektirmez.

## Birlikte oynama

Aynı ağdaki 2, 3 ya da 4 bilgisayar aynı yolda, aynı trafiğin içinde sürer. İnternet ve ek program gerekmez.

1. Biriniz **Birlikte** bölümünde **Odayı kur** der. Mod, harita, hava, trafik, süre, çarpışma ve hasar oradan seçilir. İstersen odaya şifre koy.
2. Windows ilk seferde izin sorar: **Ortak ağlar** kutusunu da işaretle, **Erişime izin ver** de. İzin yalnızca odayı kuran bilgisayarda gerekir.
3. Diğerleri **Birlikte** bölümünde odayı listeden seçer. Liste boş kalırsa odayı kuranın ekranındaki adresi yazar, örneğin `192.168.1.20`.
4. Herkes **Hazırım** der, yönetici başlatır.

| Mod | Kural |
|---|---|
| Birlikte gezi | Süre ve skor yok. Mola menüsünden arkadaşının yanına geçilir, sonradan katılınabilir |
| Makas düellosu | Aynı trafik, aynı süre, puanı yüksek olan kazanır |
| Yarış | 5, 10, 20 ya da 40 km, ilk bitiren kazanır |
| Kalkış | Yan yana 400 metre |
| Otopark | Birlikte yanlama, süreli puan |

Odayı kuran yöneticidir: turu başlatır ve bitirir, ayarları değiştirir, odayı kilitler, oyuncu susturur, atar, yasaklar ya da yöneticiliği devreder. Bağlantısı kopan oyuncu 30 saniye içinde aynı yere ve puana döner. Birlikte oynarken oyun durmaz: mola veren oyuncunun aracı saydamlaşır, ona çarpılamaz. Herkeste aynı sürüm olmalı.

Bağlanılamıyorsa: iki bilgisayar aynı Wi-Fi ya da kabloda olmalı. Misafir ağları ve bazı otel, okul ağları bilgisayarların birbirini görmesini engeller; o durumda birinin telefonundan açılan ortak bağlantı işe yarar.

## Güncelleme

Oyun açılırken yeni sürüm varsa kendi indirir, doğrular, kurar ve yeniden açılır. İnternet yoksa eldeki sürümle açılır. Ayarlar → Sürüm bölümünden kapatabilirsin.

## Kontroller

| ROG Ally / oyun kolu | Klavye | İş |
|---|---|---|
| RT, LT | W, S | Gaz, fren |
| Sol çubuk | A, D | Direksiyon, motorda yatma |
| A | Boşluk | Arabada el freni, motorda ön kaldırma |
| B, X | E, Q | Vites büyüt, küçült |
| Sol çubuğa bas | G | Otomatik ya da elle vites |
| Y | C | Kamera |
| LB | F | Selektör |
| RB | H | Korna |
| Sağ çubuk | | Etrafa bak, basınca arkaya bak |
| ▲ | Y | Havayı değiştir. Birlikte oynarken ▲ hazır mesajları açar |
| | Enter, 1 – 8 | Birlikte oynarken mesaj yaz, hazır mesaj gönder |
| ◀ | V | Sürüş modu |
| ▶ | T | Denge kontrolü |
| ☰ | P | Mola |
| ⧉ | R | Baştan başla, birlikte oynarken yola dön |

## Kaynaktan derleme

Node.js ve Windows gerekir.

```
npm install
npm run dev
npm run exe
```

## Künye

3B modeller Sketchfab'da CC BY 4.0 ile paylaşılmış çalışmalardır, oyun için değiştirildi. Tam liste: [KUNYE.md](KUNYE.md). Marka adları sahiplerine aittir, oyunun bu markalarla bağı yoktur. Trafikte hız denemesi yalnızca oyunda.
