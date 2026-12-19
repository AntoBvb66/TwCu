// Bina kuyrugunu (queueOptimizer sonucu ya da elle yazilan sira) Anto Oto Ana Bina
// betiginin plan koduna cevirir:
//   {"antoPlan":1,"name":"..","batch":10,"queue":["wood","hq",...,"R:axe","axe:40","U",...],"goal":{...}}
//
// Bina sirasi aynen kalir. Asker uretimi aciksa (gelirin %'si) her satirda basilan
// asker villageSim.simulateRows ile hesaplanir ve o satirin binasindan sonra
// "birim:adet" adimi olarak yazilir; birim ilk kez cikarken once "R:birim"
// (demircide arastirma) gelir. Temizlik aciksa secenekler ordunun tasima gucune
// gore sirayla acilir ("U").
//
// Tarayicida ve Node'da ayni calisir.

import { db, buildAccountManagerCode, buildStartupQueue, getDefaultStartLevels } from './twBuildingData.js';
import { makeSimContext, simulateRows, TROOP_PROFILES, UNITS, TROOP_FACILITIES } from './villageSim.js';

// Turkce bina adlari (betikle ayni)
export const BINA_AD = {
    hq: 'Ana Bina', barracks: 'Kışla', stable: 'Ahır', workshop: 'Atölye', first_church: 'İlk Kilise',
    church: 'Kilise', watchtower: 'Gözetleme Kulesi', academy: 'Akademi', smithy: 'Demirci', rally: 'İçtima Meydanı',
    statue: 'Heykel', market: 'Pazar', wood: 'Odun Kampı', clay: 'Kil Ocağı', iron: 'Demir Madeni',
    farm: 'Çiftlik', ware: 'Depo', hiding: 'Gizli Depo', wall: 'Duvar'
};
export const BIRIM_AD = {
    spear: 'Mızrakçı', sword: 'Kılıç Ustası', axe: 'Baltacı', archer: 'Okçu', spy: 'Casus', light: 'Hafif Atlı',
    marcher: 'Atlı Okçu', heavy: 'Ağır Atlı', ram: 'Şahmerdan', catapult: 'Mancınık'
};

// Tasima gucu (temizlik) ve temizlik secenegi acma esikleri (toplam tasima)
const TASIMA = { spear: 25, sword: 15, axe: 10, archer: 10, light: 80, marcher: 50, heavy: 50, ram: 0, catapult: 0, spy: 0 };
const TEMIZLIK_ESIK = [0, 1500, 8000, 40000];

// Tam bir koyun ordusu (asker hedefi olarak eklenirse)
export const TAM_ORDU = {
    off: { axe: 6500, light: 2800, ram: 350 },
    def: { spear: 7000, sword: 7000, heavy: 1000 }
};

// Betigin (ve oyunun) yeni koyde hazir saydigi seviyeler: plan kodu bunlardan sayar.
const BETIK_TABAN = { hq: 1, rally: 1, farm: 1, ware: 1 };
// Baslangic seviyelerine ulasan adimlar (betik tabanindan); ocaklar once, sonra ana bina vb.
const GIRIS_SIRASI = ['wood', 'clay', 'iron', 'hq', 'farm', 'ware', 'rally', 'barracks', 'smithy', 'market', 'wall',
    'hiding', 'stable', 'workshop', 'statue', 'academy', 'first_church', 'church', 'watchtower'];
export function girisKuyrugu(start) {
    const q = [];
    for (const k of GIRIS_SIRASI) {
        const taban = BETIK_TABAN[k] || 0;
        const hedef = Math.min(db[k].max, Math.max(0, parseInt(start && start[k], 10) || 0));
        for (let l = taban; l < hedef; l++) q.push(k);
    }
    return q;
}

function reqMet(req, lv) {
    for (const k in req) if ((lv[k] || 0) < req[k]) return false;
    return true;
}

/**
 * @param {object} o
 * @param {string[]} o.queue         bina anahtarlari (planlayici anahtarlari: hq, wood, ware...)
 * @param {object}   o.startLevels   baslangic seviyeleri
 * @param {object}   o.ayar          makeSimContext ayarlari {worldSpeed, mineSpeed, feed, feedUnlimited, troops, freeFinish, buildingRewards}
 * @param {boolean}  [o.temizlik]    temizlik secenekleri plana eklensin
 * @param {string}   [o.ad]          plan adi
 * @param {number}   [o.batch]       asker parti buyuklugu (adimlar en az bu kadar)
 * @param {boolean}  [o.hedefEkle]   tam koy ordusu asker hedefi olarak eklensin
 */
export function kuyruktanPlan(o) {
    const start = o.startLevels || getDefaultStartLevels();
    const batch = Math.max(1, parseInt(o.batch, 10) || 10);
    const ctx = makeSimContext(o.ayar || {});
    const rows = simulateRows(o.queue, start, ctx);
    const tr = ctx.troops;
    const profil = tr ? TROOP_PROFILES[tr.profile] : null;

    // Betik plan kodu bos koyden sayar: baslangic seviyelerine ulasan adimlar basa eklenir.
    const giris = girisKuyrugu(start);
    const q = giris.slice();
    const lv = { ...start };
    const birikim = {};          // birim -> kesirli toplam (simulasyon)
    const yazilan = {};          // birim -> plana yazilan toplam
    const arastirilan = {};
    let temizlik = 0;
    const onceki = [0, 0, 0];
    const satirlar = [];

    const temizlikAc = (cikti) => {
        if (!o.temizlik || !profil) return;
        let tasima = 0;
        for (const u in yazilan) tasima += (TASIMA[u] || 0) * yazilan[u];
        while (temizlik < 4 && tasima >= TEMIZLIK_ESIK[temizlik] && (temizlik > 0 || (lv.barracks || 0) >= 1)) {
            temizlik++;
            q.push('U');
            cikti.push({ tur: 'temizlik', metin: 'Temizlik ' + temizlik + '. seçenek' });
        }
    };

    rows.forEach((row, idx) => {
        const cikti = [];
        const insa = !row.isWarning;
        const lvBas = { ...lv };
        if (insa) lv[row.bldgId] = row.targetLvl;
        q.push(row.bldgId);

        if (profil) {
            const simdi = row.armyByFacility;
            TROOP_FACILITIES.forEach((fac, f) => {
                const d = simdi[f] - onceki[f];
                onceki[f] = simdi[f];
                if (!(d > 0)) return;
                const p = profil[fac];
                if (!p) return;
                // satirin basindaki seviyelerle basilabilen birlikler nufusca esit paylasir
                let uygun = p.units.filter(u => reqMet(UNITS[u].req, lvBas));
                if (!uygun.length) uygun = p.units.filter(u => reqMet(UNITS[u].req, lv));
                if (!uygun.length) return;
                for (const u of uygun) birikim[u] = (birikim[u] || 0) + d / uygun.length / UNITS[u].pop;
            });
            const son = idx === rows.length - 1;
            for (const u of Object.keys(birikim)) {
                const n = Math.floor(birikim[u] + 1e-6) - (yazilan[u] || 0);
                if (n <= 0 || (n < batch && !son)) continue;
                if (u !== 'spear' && !arastirilan[u]) {
                    arastirilan[u] = true;
                    q.push('R:' + u);
                    cikti.push({ tur: 'arastirma', metin: BIRIM_AD[u] + ' araştır' });
                }
                q.push(u + ':' + n);
                yazilan[u] = (yazilan[u] || 0) + n;
                cikti.push({ tur: 'asker', metin: BIRIM_AD[u] + ' +' + n + ' (toplam ' + yazilan[u] + ')' });
            }
        }
        temizlikAc(cikti);

        satirlar.push({
            sira: idx + 1, bina: row.bldgId, ad: BINA_AD[row.bldgId] || row.bldgId, seviye: row.targetLvl,
            basla: row.startTime, bitis: row.endTime, bekleme: isFinite(row.maxWait) ? row.maxWait : null,
            sure: row.buildTime, puan: row.pts, uyari: row.isWarning ? uyariMetni(row.warn) : '',
            nufus: Math.round(row.farmLimit - row.availPop), ciftlik: row.farmLimit, depo: row.wareCap,
            ordu: Math.round(row.army), cikti
        });
    });

    const kod = { antoPlan: 1, name: o.ad || 'Plan', batch, queue: q };
    if (o.hedefEkle && tr && TAM_ORDU[tr.profile]) kod.goal = { units: { ...TAM_ORDU[tr.profile] }, every: 30 };

    const son = rows[rows.length - 1];
    return {
        kod,
        // Hesap Yoneticisi sablonu bos koyden (0. seviyeden) sayar: TwCu ile ayni.
        amKodu: buildAccountManagerCode([...buildStartupQueue(start), ...o.queue], (o.ad || 'Anto').slice(0, 40)),
        satirlar,
        girisAdim: giris.length,
        ozet: {
            sure: son ? son.endTime : 0,
            puan: son ? son.pts : 0,
            ordu: { ...yazilan },
            orduNufus: son ? Math.round(son.army) : 0,
            uyari: satirlar.filter(s => s.uyari).length,
            seviye: { ...lv }
        }
    };
}

function uyariMetni(w) {
    const m = [];
    if (w.storage) m.push('depo yetmiyor');
    if (w.missing && w.missing.length) m.push('gereksinim: ' + w.missing.map(([k, l]) => (BINA_AD[k] || k) + ' ' + l).join(', '));
    if (w.farm) m.push('çiftlik dolu');
    if (w.max) m.push('en üst seviye');
    return m.join('; ');
}

/** Betik plan kodundan (antoPlan) yalniz bina sirasini cikarir: planlayici anahtarlari. */
export function plandanKuyruk(kod) {
    const q = [];
    for (const t of (kod && kod.queue) || []) {
        const s = String(t).trim();
        if (db[s]) q.push(s);
    }
    return q;
}
