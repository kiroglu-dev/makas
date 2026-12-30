// Picture quality. Every line can be set on its own; a preset is just a set of values. Nothing in here touches how the car drives.
export const GFX = [
  { id: 'res', t: 'Çözünürlük', o: [[0, 'Otomatik', 'Akıcılık düşerse kendini kısar, rahatsa açar.'], [0.6, '%60', 'Zayıf ekran kartları için.'], [0.8, '%80', 'Biraz yumuşak, daha akıcı.'], [1, '%100', 'Ekranın kendi çözünürlüğü.'], [1.5, '%150', 'Ekrandan keskin, çok ağır.']] },
  { id: 'aa', t: 'Kenar yumuşatma', o: [[0, 'Kapalı', 'Kenarlar tırtıklı kalır.'], [1, 'Akıllı', 'Az pikselle çizer, önceki karelerle tam çözünürlüğe tamamlar. En akıcısı.'], [2, '2×', 'Hafif yumuşatma.'], [4, '4×', 'Pürüzsüz kenarlar.']] },
  { id: 'shadow', t: 'Gölgeler', o: [[0, 'Düşük', 'Yalnızca yakındaki gölgeler, yumuşak kenarlı.'], [1, 'Orta', 'Yakın çevrede net gölgeler.'], [2, 'Yüksek', 'Uzağa kadar keskin gölgeler.']] },
  { id: 'gi', t: 'Işık ve temas gölgesi', o: [[0, 'Normal', 'Temel aydınlatma.'], [1, 'Gelişmiş', 'Temas gölgeleri, ışık huzmeleri, yolda yansımalar.']] },
  { id: 'live', t: 'Kaportadaki yansıma', o: [[0, 'Sabit', 'Yalnızca gökyüzü yansır.'], [1, 'Canlı', 'Geçtiğin yer ve araçlar kaportada akar.']] },
  { id: 'mat', t: 'Yüzey ayrıntısı', o: [[0, 'Normal', 'Sade yüzeyler.'], [1, 'Birebir', 'Yol kenarında çimler, içi görünen binalar, ince asfalt dokusu.']] },
  { id: 'veg', t: 'Ağaç ve çalı', o: [[0.5, 'Seyrek', 'Yarısı kadar ağaç.'], [1, 'Normal', 'Dengeli orman ve çalılar.'], [1.4, 'Sık', 'Daha dolu yol kenarları.']] },
  { id: 'dist', t: 'Görüş mesafesi', o: [[8, 'Yakın', 'Yaklaşık 700 metre.'], [11, 'Normal', 'Yaklaşık 1 kilometre.'], [14, 'Uzak', 'Yaklaşık 1,3 kilometre.']] },
  { id: 'lod', t: 'Trafik ayrıntısı', o: [[0, 'Sade', 'Uzaktaki araçlar erken sadeleşir.'], [1, 'Normal', 'Yakındaki araçlar tam ayrıntılı.'], [2, 'Yüksek', '130 metreye kadar ayrıntılı araçlar.']] },
  { id: 'smoke', t: 'Lastik dumanı', o: [[0, 'Kapalı', 'Duman yok.'], [0.5, 'Hafif', 'İnce, çabuk dağılır.'], [1, 'Normal', 'Yanlarken arkanda bulut bırakır.'], [2, 'Yoğun', 'Kalın, uzun süre havada kalır.']] },
  { id: 'skid', t: 'Lastik izi', o: [[0, 'Kapalı', 'Yolda iz kalmaz.'], [1, 'Normal', 'Son birkaç yüz metrenin izi kalır.'], [2, 'Uzun', 'İzler üç kat uzun süre silinmez.']] },
  { id: 'spark', t: 'Kıvılcım', o: [[0, 'Kapalı', 'Sürtünmede kıvılcım çıkmaz.'], [1, 'Normal', 'Bariyere sürtünce kıvılcım çıkar.'], [2, 'Bol', 'İki kat kıvılcım.']] },
  { id: 'flame', t: 'Egzoz alevi', o: [[0, 'Kapalı', 'Patlama yalnızca duyulur.'], [1, 'Açık', 'Her patlamada egzozdan alev çıkar.']] },
  { id: 'rain', t: 'Yağmur damlası', o: [[0.5, 'Az', 'İnce yağmur.'], [1, 'Normal', 'Sağanak.'], [1.6, 'Çok', 'Yoğun perde gibi yağmur.']] },
  { id: 'mb', t: 'Hareket bulanıklığı', o: [[0, 'Kapalı', 'Her kare net.'], [0.5, 'Hafif', 'Hız hissi, az bulanıklık.'], [1, 'Tam', 'Kamera gibi.']] },
  { id: 'bloom', t: 'Işık parlaması', o: [[0, 'Kapalı', 'Farlar parlamaz.'], [1, 'Normal', 'Gözün gördüğü kadar.'], [1.8, 'Güçlü', 'Gece daha parlak ışıklar.']] },
  { id: 'shake', t: 'Kamera sarsıntısı', o: [[0, 'Kapalı', 'Kamera sabit kalır.'], [1, 'Açık', 'Hızda ve çarpmada titrer.']] },
];
const base = { res: 0, aa: 4, shadow: 1, gi: 0, live: 0, mat: 0, veg: 1, dist: 11, lod: 1, smoke: 1, skid: 1, spark: 1, flame: 1, rain: 1, mb: 1, bloom: 1, shake: 1 };
export const PRESET = {
  auto: { t: 'Otomatik', d: 'Gerçekçi görüntü. Çözünürlüğü bilgisayarına göre kendi ayarlar, akıcı kalır.', v: { ...base, aa: 1, gi: 1, live: 1, mat: 1 } },
  low: { t: 'Akıcı', d: 'En akıcı görüntü, sade gölgeler.', v: { ...base, res: 0.6, aa: 2, shadow: 0, veg: 0.5, dist: 8, lod: 0, smoke: 0.5, rain: 0.5 } },
  mid: { t: 'Dengeli', d: 'Görüntü ve akıcılık arasında denge.', v: { ...base, res: 0.8 } },
  high: { t: 'Yüksek', d: 'En keskin görüntü.', v: { ...base, res: 1, shadow: 2, dist: 14, lod: 2 } },
  real: { t: 'Birebir gerçek', d: 'Canlı yansımalar, temas gölgeleri, çimler. Güçlü ekran kartı ister.', v: { ...base, aa: 1, shadow: 2, gi: 1, live: 1, mat: 1, dist: 14, lod: 2 } },
};
export const same = (a, b) => Object.keys(base).every((k) => a[k] === b[k]);
