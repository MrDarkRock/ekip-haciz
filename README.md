# Ekip Haciz

Arkadaşlarınla tarayıcıda oynanan, 1-8 kişilik korku ve taşıma oyunu. Terk edilmiş binalara girin, değerli eşyaları ışınla taşıyın, kotayı doldurun, canavarlardan kaçıp araca dönün.

![Boğa ile karşılaşma](docs/boga.jpg)

**Oyna: https://mrdarkrock.github.io/ekip-haciz/**

"Oda kur" de, Esc menüsünden davet bağlantısını kopyalayıp arkadaşlarına gönder. Kurulum ve hesap gerekmez. Bilgisayar, klavye ve fare gerekir. Chrome veya Edge önerilir.

## Neler var

- Üç mekân (konak, sanatoryum, liman deposu), her görevde yeniden üretilen planlar
- Gerçek fizik: eşya çarptıkça değer kaybeder, ağır olanı birlikte taşırsınız, taşıma arabası vardır
- Farklı davranan 9 canavar: kimi yalnızca duyar, kimi sen bakmazken yürür, kimi eşya kılığına girer
- Dükkân: 11 alet ve silah, 6 kalıcı geliştirme
- Yakınlığa göre sesli sohbet (canavarlar da duyar), sesli okunan yazılı sohbet
- Ölen oyuncunun kafasını teslim noktasına ya da araca taşıyarak geri getirme
- Türkçe, Almanca, İngilizce. Dört grafik seviyesi

| | |
|---|---|
| ![Teslim noktası](docs/teslim.jpg) | ![Sanatoryum](docs/sanatoryum.jpg) |

## Tuşlar

| Tuş | İş |
|---|---|
| WASD, Shift, C, Boşluk | yürü, koş, çömel, zıpla |
| Sol tık | ışınla tut, elde alet varsa kullan |
| Sağ tık (basılı) + fare, tekerlek | tuttuğunu döndür, yaklaştır |
| E | kapı, düğme, al, satın al |
| 1 2 3, G | cep seç, bırak |
| F, Tab, T, V | fener, harita, yazılı sohbet, bas konuş |

## Bilinmesi gerekenler

Oda, kuran kişinin tarayıcısında çalışır. O sekme kapanırsa oyun biter ve ilerleme kaydedilmez. Oyuncular birbirine doğrudan bağlanır (WebRTC), yalnızca ilk buluşma ücretsiz PeerJS sunucusundan geçer. Doğrudan bağlantıda oyuncular teknik olarak birbirinin IP adresini görebilir, kodu tanıdığın kişilerle paylaş. Bazı okul, iş ve mobil ağlar bağlantıyı engeller.

## Yerelde çalıştırma

Derleme yok. Klasörde `npx serve` ya da `python3 -m http.server` yeterli. `?local` ekiyle aynı tarayıcının sekmeleri internetsiz bağlanır.

## Lisans ve kaynaklar

Kod MIT. Modeller ve dokular [Poly Haven](https://polyhaven.com) (CC0). Sesler: "Oculus Audio Pack 01" by Oculus VR, LLC (https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), mono MP3'e çevrildi. Kütüphaneler ve yazı tipleri için `lisans/` klasörüne bak.

R.E.P.O. oyunundan esinlenen, ticari olmayan bir hayran işidir. semiwork ile bağlantısı yoktur ve oyunun hiçbir dosyasını kullanmaz.
