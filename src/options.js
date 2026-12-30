// Texts of the driving and safety options. The values themselves live in main.js (opt) and are read by physics.js and bike.js.
export const MODE_TEXT = {
  comfort: 'yumuşak gaz, erken vites, araç kaymaz', sport: 'dengeli, bas-çek yapınca arka atar', track: 'sert gaz, hızlı vites, son devire kadar', makas: 'ESP kapalı, arka hep oynar, yan yan gider',
  comfortB: 'yumuşak gaz, ön teker yerden kalkmaz', sportB: 'dengeli, ön kaldırmayı elektronik tutar', trackB: 'sert gaz, quickshifter en hızlı', makasB: 'destek yok: ön kaldırınca dengesi sende',
};
export const GAUGE = { 4: 'Cam', 0: 'Arabanın göstergesi', 1: 'Küçük ibreli', 2: 'Küçük dijital', 3: 'Kapalı' };
const gauge = { id: 'gauge', t: 'Gösterge', o: [[4, 'Cam', 'Oyunun kendi göstergesi: hız, devir, vites.'], [0, 'Aracın', 'Her arabanın kendi gösterge paneli, büyük.'], [1, 'İbreli', 'Köşede tek devir saati, ortasında vites.'], [2, 'Dijital', 'Köşede küçük rakamlı gösterge.'], [3, 'Kapalı', 'Ekranda gösterge olmaz.']] };
const lane = { id: 'lane', t: 'Şerit takibi', o: [[0, 'Kapalı', 'Direksiyon tamamen sende, virajı da sen dönersin.'], [1, 'Virajı alır', 'Yolun kıvrımını izler, şeridi sen seçersin.'], [2, 'Şeridi ortalar', 'Elini çekince en yakın şeridin ortasına yerleşir.']] };
const fcw = { id: 'fcw', t: 'Çarpışma önleme', o: [[0, 'Kapalı', 'Uyarı yok.'], [1, 'Uyarır', 'Öndeki araca hızlı yaklaşınca öter.'], [2, 'Frenler', 'Önce öter, geç kalırsan kendi frenler.']] };
const auto = { id: 'auto', t: 'Vites', o: [[1, 'Otomatik', 'Kendi değiştirir. Vites tuşuna basarsan birkaç saniye sana bırakır.'], [0, 'Elle', 'Vitesi sen değiştirirsin. Çok yavaşlarsan kendi küçültür.']] };
export const SET = [
  gauge,
  { id: 'esp', t: 'Denge kontrolü (ESP)', o: [[2, 'Tam', 'Araç kaymaya başlamadan toplanır.'], [1, 'Spor', 'Bas-çek ile arka atar, savrulmadan toplanır.'], [0, 'Kapalı', 'Makas modu: arka tamamen sende.']] },
  { id: 'tc', t: 'Çekiş kontrolü', o: [[1, 'Açık', 'Arka teker boşa dönünce gazı keser.'], [0, 'Kapalı', 'Gaz kesilmez, tekerler boşa dönebilir.']] },
  { id: 'abs', t: 'ABS', o: [[1, 'Açık', 'Tam frende tekerler kilitlenmez, direksiyon çalışır.'], [0, 'Kapalı', 'Tam frende tekerler kilitlenir, araba düz kayar.']] },
  lane, fcw, auto,
  { id: 'dmg', t: 'Hasar', o: [[1, 'Açık', 'Sert çarpma sürüşü bitirir.'], [0, 'Kapalı', 'Çarpsan da devam edersin, skor rekora yazılmaz.']] },
];
export const SETB = [
  { ...gauge, o: gauge.o.filter((q) => q[0] !== 0) },
  { id: 'esp', t: 'Ön kaldırma desteği', o: [[2, 'Tam', 'Ön en fazla bir karış kalkar.'], [1, 'Spor', 'Ön kalkar, dengesini elektronik tutar.'], [0, 'Kapalı', 'Denge tamamen sende: gazı kesmezsen arkaya düşersin.']] },
  { id: 'tc', t: 'Çekiş kontrolü', o: [[1, 'Açık', 'Arka teker boşa dönünce ya da ön kalkınca gazı keser.'], [0, 'Kapalı', 'Güçlü motorlarda gaz tek başına önü kaldırır.']] },
  { id: 'abs', t: 'ABS', o: [[1, 'Açık', 'Ön teker kilitlenmez, arka yerden kalkmaz.'], [0, 'Kapalı', 'Sert frende arka kalkar. Fazlası öne takla.']] },
  lane, fcw, auto,
  { id: 'dmg', t: 'Düşme', o: [[1, 'Açık', 'Çarpınca ya da dengeyi kaybedince düşersin.'], [0, 'Kapalı', 'Motor hep ayakta kalır, skor rekora yazılmaz.']] },
];
export const PADS = [['RT', 'Gaz'], ['LT', 'Fren, dururken basılı tutunca geri'], ['Sol ◉', 'Direksiyon, motorda yatma'], ['A', 'Arabada el freni, motorda ön kaldırma'], ['B', 'Vites büyüt'], ['X', 'Vites küçült'], ['L3', 'Otomatik ya da elle vites'], ['Y', 'Kamera'], ['LB', 'Selektör: öndeki yol verir'], ['RB', 'Korna'], ['Sağ ◉', 'Etrafa bak, basınca arkaya bak'], ['▲', 'Havayı değiştir, birlikte oynarken hazır mesajlar'], ['◀ ▶', 'Sürüş modu, denge kontrolü'], ['▼', 'Uzun far'], ['☰', 'Mola'], ['⧉', 'Baştan başla, birlikte oynarken yola dön']];
export const KEYS = [['W ↑', 'Gaz'], ['S ↓', 'Fren, dururken basılı tutunca geri'], ['A D', 'Direksiyon'], ['Boşluk', 'Arabada el freni, motorda ön kaldırma'], ['E Q', 'Vites büyüt, küçült'], ['G', 'Otomatik ya da elle vites'], ['C', 'Kamera'], ['Y', 'Havayı değiştir'], ['F', 'Selektör'], ['H', 'Korna'], ['V', 'Sürüş modu'], ['T', 'ESP: tam, spor, kapalı'], ['K', 'Şerit takibi'], ['N', 'Gösterge'], ['B', 'Pop & bang seviyesi'], ['L', 'Uzun far'], ['M', 'Sesi kapat'], ['R', 'Baştan başla, birlikte oynarken yola dön'], ['Enter', 'Birlikte oynarken mesaj yaz'], ['1 – 8', 'Birlikte oynarken hazır mesaj'], ['P Esc', 'Mola']];
export const TIPS = [
  ['Birlikte oynama', 'İki bilgisayar aynı ağda olsun. Biriniz Birlikte bölümünden oda kursun, diğeri listeden katılsın. Listede görünmezse oda sahibinin ekranındaki adresi yazın.'],
  ['Motorda ön kaldırma', 'Gaz verirken ön kaldırma tuşunu basılı tut. Spor ayarda motor dengeyi kendi tutar. Desteği kapatırsan ön yükselmeye devam eder: gazı azalt ya da arka frene dokun, yoksa arkaya düşersin.'],
  ['Motorda arka kaldırma', 'ABS’yi kapat, düz giderken sert fren yap. Arka yükselince freni gevşet.'],
  ['Launch control', 'Dururken frene ve gaza birlikte bas. Devir sabitlenince freni bırak, gazı bırakma.'],
  ['Arabanın arkasını atmak', 'Makas sırasında gazı bırakıp hemen tekrar kökle: arka lastikler tutunmayı bırakır, araç yan döner. Toplamak için gazı azalt, ters yöne kır.'],
  ['Karda sürmek', 'Yumuşak ol, erken fren yap. Tekerlek izleri beyaz kısımdan daha iyi tutar. Parlayan yerler buzdur, orada direksiyona ve frene dokunma.'],
];
