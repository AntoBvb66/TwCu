// Tarayicida yerel hesap (sunucu yoksa): sayfa bunu module worker olarak acar.
import { hesapla } from './motor/hesap.js';
import { GIRDI } from './motor/girdi.js';

self.onmessage = async (e) => {
    const { tur, girdi } = e.data;
    try {
        if (!GIRDI[tur]) throw new Error('Bilinmeyen iş türü');
        const g = GIRDI[tur](girdi || {});
        self.postMessage({ tip: 'girdi', girdi: g });
        const sonuc = await hesapla(tur, g, (m) => self.postMessage(m));
        self.postMessage({ tip: 'sonuc', sonuc });
    } catch (err) {
        self.postMessage({ tip: 'hata', hata: String((err && err.message) || err) });
    }
};
