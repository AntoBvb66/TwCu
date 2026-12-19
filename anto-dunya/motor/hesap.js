// Uc hesap turu; sunucudaki isci ve tarayicidaki yerel isci ayni kodu calistirir.
//   kuyruk: en hizli bina kuyrugu (TwCu queueOptimizer) + asker/arastirma/temizlik adimlari -> plan kodu
//   ordu:   verilen gunde en guclu ordu / hedef birliklere en kisa sure (AntoMotor)
//   dene:   hazir bir plan kodunun bu dunyada nasil ilerledigi (AntoMotor)
// bildir({tip:'ilerleme', ilerleme, toplam, asama}) ara durum icin cagrilir.

import { optimizeQueue } from './queueOptimizer.js';
import { kuyruktanPlan } from './birlestir.js';
import AntoMotor from './ordu.js';

async function kuyruk(g, bildir) {
    let son = 0;
    const sonuc = await optimizeQueue({
        startLevels: g.startLevels,
        worldSpeed: g.ayar.worldSpeed,
        mineSpeed: g.ayar.mineSpeed,
        mode: g.mod,
        deep: g.detayli,
        feed: g.ayar.feed,
        feedUnlimited: g.ayar.feedUnlimited,
        troops: g.ayar.troops,
        freeFinish: g.ayar.freeFinish,
        buildingRewards: g.ayar.buildingRewards,
        goal: g.mod === 'custom' ? g.ozelHedef : undefined
    }, (ilerleme, toplam, asama) => {
        const simdi = Date.now();
        if (simdi - son < 300) return;
        son = simdi;
        bildir({ tip: 'ilerleme', ilerleme, toplam, asama });
    });
    if (!sonuc) throw new Error('Bu ayarlarla hedefe ulaşan bir kuyruk bulunamadı. Başlangıç seviyelerini kontrol edin.');
    if (!sonuc.queue.length) throw new Error('Köy bu hedefe zaten ulaşmış: yapılacak bina yok.');
    const plan = kuyruktanPlan({
        queue: sonuc.queue, startLevels: g.startLevels, ayar: g.ayar,
        temizlik: g.temizlik, ad: g.ad, batch: g.parti, hedefEkle: g.hedefEkle
    });
    return {
        optimizer: { sure: sonuc.seconds, insaat: sonuc.buildSeconds, birikim: sonuc.extraSeconds, denenen: sonuc.explored, ordu: sonuc.army || null },
        kuyruk: sonuc.queue,
        plan
    };
}

function ordu(g, bildir) {
    const is = AntoMotor.uretIs(g.dunya, g.hedef);
    let son = 0;
    while (!is.ilerle(4)) {
        const simdi = Date.now();
        if (simdi - son > 300) { son = simdi; bildir({ tip: 'ilerleme', ilerleme: is.yapilan(), toplam: is.toplam, asama: 'search' }); }
    }
    const r = is.sonuc();
    return { sonuc: sadelestir(r), kod: AntoMotor.planKodu(r, g.ad, g.parti, g.hedefEkle) };
}

function dene(g) {
    const r = AntoMotor.simuleKod(g.dunya, g.kod, g.gun);
    return { sonuc: sadelestir(r), kod: g.kod };
}

// structured clone / JSON'a uygun sonuc
function sadelestir(r) {
    return {
        ek: r.ek, Tson: r.Tson, simSonu: r.simSonu, ulasma: r.ulasma,
        tablo: r.tablo, adim: r.adim, gun: r.gun, uyari: r.uyari.slice(0, 50),
        puan: r.puan, lv: r.lv, hedef: r.hedef, pop: r.pop, ciftlik: r.ciftlik, q: r.q
    };
}

export async function hesapla(tur, girdi, bildir) {
    bildir = bildir || (() => {});
    if (tur === 'kuyruk') return kuyruk(girdi, bildir);
    if (tur === 'ordu') return ordu(girdi, bildir);
    if (tur === 'dene') return dene(girdi);
    throw new Error('Bilinmeyen iş türü');
}
