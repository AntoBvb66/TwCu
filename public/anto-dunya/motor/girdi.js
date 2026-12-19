// Sayfadan gelen ham girdiyi denetleyip hesap motorlarinin bekledigi bicime cevirir.
// Sunucu (sunucu/sunucu.js) ve tarayicidaki yerel hesap (web/isci.js) ayni kurallari kullanir.

import { db, getDefaultStartLevels } from './twBuildingData.js';

const sayi = (v, min, max, vars) => {
    const n = Number(v);
    if (v === '' || v === null || v === undefined || !isFinite(n)) return vars;
    return Math.min(max, Math.max(min, n));
};
const tam = (v, min, max, vars) => Math.round(sayi(v, min, max, vars));
export const metin = (v, uz, vars) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, uz) : '') || vars;
const evet = (v) => v === true;

export const MODLAR = ['academy', 'noble', 'full', 'res', 'military', 'feed', 'custom'];
export const BIRIMLER = ['spear', 'sword', 'axe', 'archer', 'spy', 'light', 'marcher', 'heavy', 'ram', 'catapult'];

function seviyeler(v, varsayilan) {
    const out = {};
    for (const k of Object.keys(db)) {
        const d = varsayilan ? (varsayilan[k] || 0) : 0;
        out[k] = tam(v && v[k], 0, db[k].max, d);
    }
    return out;
}

function kuyruk(b) {
    const a = b.ayar || {};
    const mod = MODLAR.includes(b.mod) ? b.mod : 'academy';
    const besleme = tam(a.besleme, 0, 1000000, 0);
    const pay = tam(a.askerPay, 0, 90, 0);
    const g = {
        mod,
        detayli: evet(b.detayli),
        startLevels: seviyeler(b.baslangic, getDefaultStartLevels()),
        ozelHedef: mod === 'custom' ? seviyeler(b.ozelHedef, null) : undefined,
        ayar: {
            worldSpeed: sayi(a.dunyaHizi, 0.1, 50, 1),
            mineSpeed: sayi(a.hammaddeHizi, 0.1, 50, 1),
            feed: besleme > 0 ? { w: besleme, c: besleme, i: besleme } : undefined,
            feedUnlimited: evet(a.sinirsiz),
            troops: pay > 0 ? { share: pay, profile: a.profil === 'def' ? 'def' : 'off' } : null,
            freeFinish: evet(a.ucretsizBitirme),
            buildingRewards: evet(a.binaOdulu)
        },
        temizlik: evet(b.temizlik),
        ad: metin(b.ad, 60, 'Plan'),
        parti: tam(b.parti, 1, 1000, 10),
        hedefEkle: evet(b.hedefEkle)
    };
    if (mod === 'custom' && !Object.keys(db).some(k => g.ozelHedef[k] > g.startLevels[k])) {
        throw new Error('Özel hedefte en az bir binanın seviyesi başlangıçtan yüksek olmalı.');
    }
    return g;
}

function dunya(d) {
    d = d || {};
    return { hiz: sayi(d.hiz, 0.1, 50, 1), hamCarpan: sayi(d.hamCarpan, 0.1, 50, 1), temizlik: d.temizlik !== false, okcu: evet(d.okcu) };
}

function ordu(b) {
    const h = b.hedef || {};
    const birlik = {};
    for (const u of BIRIMLER) { const n = tam(h.birlik && h.birlik[u], 0, 100000, 0); if (n > 0) birlik[u] = n; }
    if (!Object.keys(birlik).length) throw new Error('En az bir birlik hedefi girin.');
    return {
        dunya: dunya(b.dunya),
        hedef: {
            tarz: ['saldiri', 'savunma', 'karisik'].includes(h.tarz) ? h.tarz : 'saldiri',
            gun: tam(h.gun, 1, 120, 10), mod: h.mod === 'hedef' ? 'hedef' : 'azami',
            birlik, sur: tam(h.sur, 0, 20, 0), akademi: evet(h.akademi)
        },
        ad: metin(b.ad, 60, 'Plan'), parti: tam(b.parti, 1, 1000, 10), hedefEkle: evet(b.hedefEkle)
    };
}

function dene(b) {
    const k = b.kod;
    if (!k || !Array.isArray(k.queue) || !k.queue.length || k.queue.length > 5000) throw new Error('Plan kodu okunamadı.');
    const kod = {
        antoPlan: 1, name: metin(k.name, 60, 'Plan'), batch: tam(k.batch, 1, 1000, 10),
        queue: k.queue.map(t => String(t).slice(0, 80))
    };
    if (k.goal && typeof k.goal === 'object' && k.goal.units) {
        const units = {};
        for (const u of BIRIMLER) { const n = tam(k.goal.units[u], 0, 100000, 0); if (n > 0) units[u] = n; }
        if (Object.keys(units).length) kod.goal = { units, every: tam(k.goal.every, 1, 1440, 30) };
    }
    return { dunya: dunya(b.dunya), kod, gun: tam(b.gun, 1, 200, 60) };
}

export const GIRDI = { kuyruk, ordu, dene };
