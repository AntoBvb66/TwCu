// Koy ekonomisi ve insaat kuyrugu simulasyonu.
//
// Planlayicinin tablosu (BuildingPlanner.jsx) ile kuyruk optimizasyonu
// (queueOptimizer.js) ayni sayilari uretsin diye hesap tek yerde: tablo "bu
// sirayi uygularsam ne olur", optimizasyon "hangi sira en hizlisi" sorusunu
// ayni fizikle cevapliyor.
//
// Model:
//   - Insaatlar oyundaki gibi tek kuyrukta sirayla yapilir. Her adimda once
//     maliyet birikene kadar beklenir, maliyet odenir, insaat suresince uretim
//     devam eder. Depo doluysa fazlasi kaybolur.
//   - Besleme: baska koylerden saatte sabit miktarda hammadde gelir. "Sinirsiz"
//     secilirse hammadde hic beklenmez; depo tavani ve ciftlik yine gecerlidir.
//   - Asker uretimi: gelirin secilen payi askere ayrilir. Pay her hammadde icin
//     ayridir (odunun, kilin ve demirin o kadari): demir agirlikli birlikler demir
//     ocagi dusukken kil ile basilamaz. Uretim binalarinin harcayabildigi kadari
//     askere gider, harcanamayan kisim depoda kalir ve insaata yarar; ama asker
//     acisindan kayiptir (st.idle bunu olcer, asker modu bunu cezalandirir).
//     Ciftlik dolunca asker basilamaz: pay kesilmez, kayip da yazilmaz.
//     Askerin nufusu ciftlikte yer kaplar; her insaat kendi nufusunu onceden
//     ayirdigi icin asker siradaki binanin yerini kapmaz.
//   - Ucretsiz bitirme (istege bagli): son 3 dakikasi kalan insaat oyunda ucretsiz
//     aninda bitirilebilir. Ayar aciksa her insaat 180 sn kisalir.
//   - Bina odulleri (istege bagli, ilk koy): kuyrukta insa edilen her yeni seviye
//     maliyetinin %10'u kadar odul verir. Oduller depoya degil ayri bir havuza
//     (st.rw/rc/ri) girer, depoyu tasirmaz; bir maliyet odenirken uretimin
//     yetismedigi kadari havuzdan cekilir. Baslangic seviyeleri odul vermez.

import {
    buildTimes, hqModifiers, db,
    timeToSeconds, calc, getFarmCapacity, getWareCapacity
} from './twBuildingData.js';

// --- Bina sirasi ve onceden hesaplanan tablolar ----------------------------
// Seviyeler bina anahtari yerine bu sira ile duz bir dizide tutulur; arama
// milyonlarca durum urettigi icin nesne kopyalamaktan cok daha ucuz. (Kucuk
// tamsayi dizisini kopyalamak Uint8Array kopyalamaktan belirgin hizli: ~%12.)

export const BKEYS = Object.keys(db);
export const BIDX = {};
BKEYS.forEach((key, idx) => { BIDX[key] = idx; });
export const NB = BKEYS.length;

export const I_HQ = BIDX.hq;
export const I_WOOD = BIDX.wood;
export const I_CLAY = BIDX.clay;
export const I_IRON = BIDX.iron;
export const I_FARM = BIDX.farm;
export const I_WARE = BIDX.ware;

// Bina odulu (ilk koyun "Oduller" sekmesi): tamamlanan seviyenin maliyetinin
// %10'u, her hammadde icin ayri; en az 150 odun / 150 kil / 100 demir, en cok 2000.
export const REWARD = { rate: 0.10, minW: 150, minC: 150, minI: 100, max: 2000 };

function rewardOf(cost, min) {
    return Math.min(REWARD.max, Math.max(min, Math.round(cost * REWARD.rate)));
}

// Her bina ve seviye icin maliyet, nufus, puan ve ham insa suresi (dunya hizi
// ve ana bina indirimi uygulanmamis), ayrica 0. seviyeden kumulatif toplamlar.
// Nufus ve puan o seviyedeki toplam degerdir, artis degil.
// rewW/C/I: o seviyenin odulu, crewW/C/I: kumulatif odul, cposW/C/I: odulun
// maliyeti astigi kismin kumulatifi (o hammaddede net kazandiran seviyeler;
// optimizasyonun alt siniri icin).
export const LEVEL = BKEYS.map(key => {
    const d = db[key];
    const t = {
        max: d.max,
        req: Object.keys(d.req).map(r => [BIDX[r], d.req[r]]),
        w: [0], c: [0], i: [0], pop: [0], pts: [0], sec: [0],
        cw: [0], cc: [0], ci: [0], csec: [0],
        rewW: [0], rewC: [0], rewI: [0],
        crewW: [0], crewC: [0], crewI: [0],
        cposW: [0], cposC: [0], cposI: [0]
    };
    for (let lvl = 1; lvl <= d.max; lvl++) {
        const raw = buildTimes[lvl] ? buildTimes[lvl][d.timeIdx] : null;
        t.w[lvl] = calc(d.wB, d.wF, lvl);
        t.c[lvl] = calc(d.cB, d.cF, lvl);
        t.i[lvl] = calc(d.iB, d.iF, lvl);
        t.pop[lvl] = calc(d.pB, d.pF, lvl);
        t.pts[lvl] = calc(d.ptsB, 1.2, lvl);
        t.sec[lvl] = raw ? timeToSeconds(raw) : null;
        t.cw[lvl] = t.cw[lvl - 1] + t.w[lvl];
        t.cc[lvl] = t.cc[lvl - 1] + t.c[lvl];
        t.ci[lvl] = t.ci[lvl - 1] + t.i[lvl];
        t.csec[lvl] = t.csec[lvl - 1] + (t.sec[lvl] || 0);
        t.rewW[lvl] = rewardOf(t.w[lvl], REWARD.minW);
        t.rewC[lvl] = rewardOf(t.c[lvl], REWARD.minC);
        t.rewI[lvl] = rewardOf(t.i[lvl], REWARD.minI);
        t.crewW[lvl] = t.crewW[lvl - 1] + t.rewW[lvl];
        t.crewC[lvl] = t.crewC[lvl - 1] + t.rewC[lvl];
        t.crewI[lvl] = t.crewI[lvl - 1] + t.rewI[lvl];
        t.cposW[lvl] = t.cposW[lvl - 1] + Math.max(0, t.rewW[lvl] - t.w[lvl]);
        t.cposC[lvl] = t.cposC[lvl - 1] + Math.max(0, t.rewC[lvl] - t.c[lvl]);
        t.cposI[lvl] = t.cposI[lvl - 1] + Math.max(0, t.rewI[lvl] - t.i[lvl]);
    }
    return t;
});

export const WARE = [];
export const FARM = [];
export const HQ_MOD = [];
const PROD_RAW = [0];
for (let lvl = 0; lvl <= 30; lvl++) {
    WARE[lvl] = getWareCapacity(lvl);
    FARM[lvl] = getFarmCapacity(lvl);
    HQ_MOD[lvl] = hqModifiers[Math.min(30, Math.max(1, lvl))] || 1.0;
    if (lvl > 0) PROD_RAW[lvl] = 30 * Math.pow(1.163118, lvl - 1);
}

// getProduction ile birebir ayni sonuc (ayni islem sirasi): saatlik uretim.
function prodPerHour(level, resSpeed) {
    return level === 0 ? 5 * resSpeed : Math.round(PROD_RAW[level] * resSpeed);
}

// Insaatin son 3 dakikasi ucretsiz aninda bitirilebilir (sure dunya hizindan bagimsiz).
export const FREE_FINISH_SECONDS = 180;

// Bir seviyenin insa suresi. Hizli dunyalarda ucuz seviyeler saniyenin altina
// duser; oyunda oldugu gibi en az 1 saniye sayilir. freeFinish aciksa son 180 sn
// duser: 3 dakikadan kisa insaat aninda biter.
export function buildSeconds(b, target, hqLevel, worldSpeed, freeFinish) {
    const raw = LEVEL[b].sec[target];
    if (raw === null || raw === undefined) return null;
    const secs = Math.max(1, Math.round((raw * HQ_MOD[hqLevel]) / worldSpeed));
    if (!freeFinish) return secs;
    return secs <= FREE_FINISH_SECONDS ? 0 : secs - FREE_FINISH_SECONDS;
}

// --- Asker uretimi ---------------------------------------------------------
// Standart dunya birlik verisi. time: ham sure; gercek sure
// time * 2/3 * 1.06^-binaSeviyesi / dunyaHizi (UnitCalculator ile ayni formul).

export const UNITS = {
    spear: { w: 50, c: 30, i: 10, pop: 1, time: 1020, facility: 'barracks', req: { barracks: 1 } },
    sword: { w: 30, c: 30, i: 70, pop: 1, time: 1500, facility: 'barracks', req: { barracks: 1, smithy: 1 } },
    axe: { w: 60, c: 30, i: 40, pop: 1, time: 1320, facility: 'barracks', req: { barracks: 1, smithy: 2 } },
    light: { w: 125, c: 100, i: 250, pop: 4, time: 1800, facility: 'stable', req: { stable: 3 } },
    heavy: { w: 200, c: 150, i: 600, pop: 6, time: 3600, facility: 'stable', req: { stable: 10, smithy: 15 } },
    ram: { w: 300, c: 200, i: 200, pop: 5, time: 4800, facility: 'workshop', req: { workshop: 1 } }
};

// Hangi uretim binasinda hangi birlikler basilir ve asker payinin ne kadari o
// binaya ayrilir (uc bina ayni anda calisir). Ayni binada birden fazla birlik
// varsa (savunmada mizrak + kilic) nufusca esit paylasilir. Oranlar tipik bir
// tam koyu verir:
//   saldiri: ~6.500 balta, ~2.800 hafif atli, ~350 kocbasi
//   savunma: nufusun ~%75'i mizrak + kilic, gerisi agir atli
export const TROOP_PROFILES = {
    off: {
        barracks: { units: ['axe'], share: 0.35 },
        stable: { units: ['light'], share: 0.55 },
        workshop: { units: ['ram'], share: 0.10 }
    },
    def: {
        barracks: { units: ['spear', 'sword'], share: 0.7 },
        stable: { units: ['heavy'], share: 0.3 }
    }
};

// Sira sabit: asker dagilimi (ab/as/aw) hep kisla, ahir, atolye.
export const TROOP_FACILITIES = ['barracks', 'stable', 'workshop'];

// Uretim binasi seviyesine gore sure carpani: 2/3 * 1.06^-seviye.
const TROOP_TIME = [];
for (let lvl = 0; lvl <= 30; lvl++) TROOP_TIME[lvl] = (2 / 3) * Math.pow(1.06, -lvl);

function reqMet(req, lv) {
    for (let k = 0; k < req.length; k++) if (lv[req[k][0]] < req[k][1]) return false;
    return true;
}

// --- Simulasyon baglami ----------------------------------------------------

/**
 * Ayarlari hizli hesap icin hazirlar.
 *
 * @param {object} settings
 * @param {number} settings.worldSpeed     dunya hizi
 * @param {number} settings.mineSpeed      hammadde uretim faktoru
 * @param {object} [settings.feed]         baska koylerden saatlik gelen hammadde {w, c, i}
 * @param {boolean} [settings.feedUnlimited] hammadde hic beklenmesin
 * @param {object} [settings.troops]       asker uretimi {share: % (0-90), profile: 'off'|'def'}
 * @param {boolean} [settings.freeFinish]  son 3 dakika ucretsiz bitirilsin (varsayilan kapali)
 * @param {boolean} [settings.buildingRewards] ilk koyun bina odulleri (varsayilan kapali)
 */
export function makeSimContext(settings) {
    const worldSpeed = settings.worldSpeed > 0 ? settings.worldSpeed : 1;
    const mineSpeed = settings.mineSpeed > 0 ? settings.mineSpeed : 1;
    const resSpeed = worldSpeed * mineSpeed;

    const prod = new Float64Array(31);
    for (let lvl = 0; lvl <= 30; lvl++) prod[lvl] = prodPerHour(lvl, resSpeed) / 3600;

    const feed = settings.feed || {};
    const ctx = {
        worldSpeed, resSpeed, prod,
        freeFinish: !!settings.freeFinish,
        rewards: !!settings.buildingRewards,
        feedW: Math.max(0, +feed.w || 0) / 3600,
        feedC: Math.max(0, +feed.c || 0) / 3600,
        feedI: Math.max(0, +feed.i || 0) / 3600,
        feedUnlimited: !!settings.feedUnlimited,
        // En son ciftlikte binalardan artan yer: asker bundan fazlasini kaplamaz.
        // Planlayici tablosu ve optimizasyon kendi kuyruguna gore doldurur.
        finalRoom: Infinity,
        troops: null
    };

    const tr = settings.troops;
    const profile = tr && TROOP_PROFILES[tr.profile];
    if (profile && tr.share > 0) {
        const share = Math.min(90, tr.share) / 100;
        ctx.troops = {
            share,
            profile: tr.profile,
            // Bosa giden payi sureye ceviren olcu: tam koyun (ocaklar 30) saniyede
            // askere ayirdigi hammadde. "Harcanamayan X hammaddeyi tam koy kac
            // saniyede telafi eder" demek; boylece seviye 1 ocakla gecen bir saat,
            // seviye 30 ocakla gecen bir saatle ayni sayilmaz. Sinirsiz beslemede
            // hammadde olculmedigi icin ceza dogrudan suredir.
            ref: settings.feedUnlimited ? 1
                : share * (3 * prod[30] + ctx.feedW + ctx.feedC + ctx.feedI),
            // Birlik karisiminin hammadde dagilimi (toplami 1): profilin harcadigi
            // her 1 hammaddenin ne kadari odun/kil/demir. economy() bununla
            // "ocaklar bu karisima en fazla ne kadar yetiyor" hesabini yapar.
            mix: troopMix(profile),
            facilities: TROOP_FACILITIES.map(key => {
                const p = profile[key] || { units: [], share: 0 };
                const units = p.units.map(id => {
                    const u = UNITS[id];
                    return {
                        id, pop: u.pop, time: u.time,
                        // nufus basina maliyet: toplam ve hammadde hammadde
                        rpp: (u.w + u.c + u.i) / u.pop,
                        w: u.w / u.pop, c: u.c / u.pop, i: u.i / u.pop,
                        req: Object.keys(u.req).map(r => [BIDX[r], u.req[r]])
                    };
                });
                // Binanin kapasitesi yalnizca kendi seviyesine ve birliklerinin on
                // kosul binalarina baglidir; o seviyeler anahtar yapilip onbelleklenir.
                const deps = [BIDX[key]];
                for (const u of units) for (const [r] of u.req) if (!deps.includes(r)) deps.push(r);
                return { key, idx: BIDX[key], share: p.share, units, deps, cache: new Map() };
            })
        };
    }
    return ctx;
}

// Profildeki butun binalar tam calissa harcanan hammaddenin odun/kil/demir orani.
function troopMix(profile) {
    const mix = { w: 0, c: 0, i: 0 };
    for (const key of TROOP_FACILITIES) {
        const p = profile[key];
        if (!p || !(p.share > 0) || p.units.length === 0) continue;
        let w = 0, c = 0, i = 0;
        for (const id of p.units) {
            const u = UNITS[id];
            w += u.w / u.pop; c += u.c / u.pop; i += u.i / u.pop;
        }
        const total = w + c + i;
        mix.w += p.share * w / total; mix.c += p.share * c / total; mix.i += p.share * i / total;
    }
    const sum = mix.w + mix.c + mix.i || 1;
    mix.w /= sum; mix.c /= sum; mix.i /= sum;
    return mix;
}

// Bir uretim binasinin tam hizdaki nufus/sn hizi ve nufus basina maliyeti
// (toplam rpp ve odun/kil/demir). On kosulu tutmayan birlik basilamaz; hic
// birlik yoksa hiz 0.
const NO_CAPACITY = { pop: 0, rpp: 0, w: 0, c: 0, i: 0 };

function facilityCapacity(fac, lv, ctx) {
    const level = lv[fac.idx];
    if (level === 0) return NO_CAPACITY;

    let key = 0;
    for (let k = 0; k < fac.deps.length; k++) key = key * 32 + lv[fac.deps[k]];
    let out = fac.cache.get(key);
    if (out) return out;

    out = { pop: 0, rpp: 0, w: 0, c: 0, i: 0 };
    let n = 0, secPerPop = 0, rpp = 0, w = 0, c = 0, i = 0;
    for (const u of fac.units) {
        if (!reqMet(u.req, lv)) continue;
        n++;
        secPerPop += u.time * TROOP_TIME[level] / u.pop;
        rpp += u.rpp; w += u.w; c += u.c; i += u.i;
    }
    if (n) {
        out.pop = n * ctx.worldSpeed / secPerPop;
        out.rpp = rpp / n; out.w = w / n; out.c = c / n; out.i = i / n;
    }
    fac.cache.set(key, out);
    return out;
}

/**
 * Bir adim boyunca gecerli hizlar (saniyede).
 *   gw/gc/gi: brut gelir (ocaklar + besleme)
 *   w/c/i:    asker basilirken insaata kalan gelir (brut - askere harcanan);
 *             ciftlik dolunca (tFull'dan sonra) insaat brut geliri alir
 *   popRate:  basilan asker nufusu/sn, fac[0..2]: kisla/ahir/atolye payi
 *   tFull:    ciftlik dolana kadarki sure
 *   spend:    askere fiilen harcanan hammadde/sn, budget: askere ayrilan pay/sn
 *             (sinirsiz beslemede ikisi de olcusuz: budget 1, spend calisan pay)
 *   able:     payin, ocaklarin birlik karisimina yettigi kismi/sn. Uretim
 *             binalari sinirsiz hizli olsa bu kadar harcanirdi; spend ile farki
 *             kisla/ahir/atolyenin yetismedigi kisimdir (tabloda gosterilen kayip).
 *
 * Ciftlikte askere yer yoksa pay ayrilmaz: budget 0, insaat brut geliri alir.
 *
 * pop: binalarin nufusu (siradaki insaatin nufusu dahil), army: asker nufusu.
 */
export function economy(lv, pop, army, ctx, eco) {
    const pw = ctx.prod[lv[I_WOOD]] + ctx.feedW;
    const pc = ctx.prod[lv[I_CLAY]] + ctx.feedC;
    const pi = ctx.prod[lv[I_IRON]] + ctx.feedI;
    eco.gw = pw; eco.gc = pc; eco.gi = pi;
    eco.w = pw; eco.c = pc; eco.i = pi;
    eco.tFull = Infinity;
    eco.popRate = 0;
    eco.spend = 0;
    eco.budget = 0;
    eco.able = 0;
    if (!eco.fac) eco.fac = [0, 0, 0];
    eco.fac[0] = eco.fac[1] = eco.fac[2] = 0;

    const tr = ctx.troops;
    if (!tr) return eco;

    // Asker o anki ciftlige sigdigi kadar basilir (sonraki insaat icin ciftlik
    // yukseltilir), ama en son ciftlikte hedefteki tum binalara yer kalmali;
    // yoksa ciftlik askerle dolar ve son seviyeler hic yapilamaz.
    // Yer yoksa asker basilamaz: pay kesilmez, gelirin tamami insaata kalir.
    const room = Math.min(FARM[lv[I_FARM]] - pop, ctx.finalRoom) - army;
    if (room <= 0) return eco;

    const s = tr.share;

    if (ctx.feedUnlimited) {
        // Hammadde siniri yok: calisan her bina tam hizda basar.
        eco.budget = 1;
        eco.able = 1;
        for (let f = 0; f < 3; f++) {
            const fac = tr.facilities[f];
            if (fac.share <= 0) continue;
            const cap = facilityCapacity(fac, lv, ctx);
            if (cap.pop <= 0) continue;
            eco.fac[f] = cap.pop;
            eco.spend += fac.share;
            eco.popRate += cap.pop;
        }
    } else {
        eco.budget = s * (pw + pc + pi);
        const mix = tr.mix;
        eco.able = Math.min(eco.budget,
            mix.w > 0 ? s * pw / mix.w : Infinity,
            mix.c > 0 ? s * pc / mix.c : Infinity,
            mix.i > 0 ? s * pi / mix.i : Infinity);
        // 1) Her uretim binasi payin kendine dusen kismini harcamak ister; binanin
        //    hizi yetmiyorsa tam hizinda calisir.
        let dw = 0, dc = 0, di = 0;
        for (let f = 0; f < 3; f++) {
            const fac = tr.facilities[f];
            if (fac.share <= 0) continue;
            const cap = facilityCapacity(fac, lv, ctx);
            if (cap.pop <= 0) continue;
            const rate = Math.min(1, fac.share * eco.budget / (cap.pop * cap.rpp)) * cap.pop;
            eco.fac[f] = rate;
            dw += rate * cap.w; dc += rate * cap.c; di += rate * cap.i;
        }
        // 2) Hammadde hammadde sinir: askere her hammaddenin en fazla payi kadari
        //    gider. Darbogaz olan hammadde (cogu zaman demir) tum uretimi ayni
        //    oranda kisar; birlik karisimi bozulmaz.
        let mu = 1;
        if (dw * mu > s * pw) mu = s * pw / dw;
        if (dc * mu > s * pc) mu = s * pc / dc;
        if (di * mu > s * pi) mu = s * pi / di;
        dw *= mu; dc *= mu; di *= mu;
        for (let f = 0; f < 3; f++) {
            eco.fac[f] *= mu;
            eco.popRate += eco.fac[f];
        }
        eco.spend = dw + dc + di;
        // able tam karisimi varsayar; ahir yokken kisla tek basina daha fazlasini
        // harcayabilir. Harcanabilir pay, harcanandan az gosterilmez.
        if (eco.able < eco.spend) eco.able = eco.spend;
        // Harcanamayan pay insaata kalir.
        eco.w = pw - dw; eco.c = pc - dc; eco.i = pi - di;
    }
    if (eco.popRate > 0) eco.tFull = room / eco.popRate;
    return eco;
}

// Verilen son seviyelerde ciftligin binalardan artan yeri (askere kalan).
export function finalRoom(lvEnd) {
    let pop = 0;
    for (let b = 0; b < NB; b++) pop += LEVEL[b].pop[lvEnd[b]];
    return FARM[lvEnd[I_FARM]] - pop;
}

// Eksik miktarin birikme suresi.
export function waitFor(stock, need, rate) {
    return need > stock ? (need - stock) / rate : 0;
}

// dt saniye sonraki stok; depo tavaninda durur.
export function grow(stock, rate, dt, cap) {
    const v = stock + rate * dt;
    return v > cap ? cap : v;
}

// Asker uretimini dt saniye ilerletir: nufus, binalara dagilimi ve butce.
// Ciftlik adimin ortasinda dolarsa (tFull) uretim orada durur; sonrasinda pay
// ayrilmaz, kayip da yazilmaz.
// idle: harcanamayan payin sure karsiligi (hacim / ctx.troops.ref).
function recruit(st, eco, dt, ctx) {
    if (dt <= 0 || eco.budget <= 0) return;
    const active = eco.popRate > 0 && eco.tFull < dt ? eco.tFull : dt;
    st.tb += eco.able * active;
    if (eco.popRate > 0) {
        st.ab += eco.fac[0] * active;
        st.as += eco.fac[1] * active;
        st.aw += eco.fac[2] * active;
        st.army += eco.popRate * active;
        st.ts += eco.spend * active;
    }
    st.idle += (eco.budget - eco.spend) * active / ctx.troops.ref;
}

// Bir insaatin hammadde hesabi: maliyet birikene kadar bekle, ode, insaat
// suresince uretim devam etsin. Hem optimizasyon (stepBuild) hem tablo
// (simulateRows) bunu kullanir; iki tarafin sayilari bu yuzden birebir aynidir.
// Asker basiliyorsa ciftlik dolana kadar (eco.tFull) insaata kalan gelir, sonra
// brut gelir islenir.
// Odul havuzu (st.rw/rc/ri): bekleme, maliyetin havuzu asan kismi uretimle
// birikene kadar surer; odeme aninda depoda eksik kalan havuzdan cekilir.
// Cekilen miktar yalnizca eksigi kapatir, bu yuzden depoyu hic tasirmaz ve
// darbogaz olmayan hammaddenin odulu bosuna harcanmaz.
// Sonuc out'a yazilir: wait (bekleme), w/c/i (bitisteki stok), rw/rc/ri (havuz).
const PAY = { wait: 0, w: 0, c: 0, i: 0, rw: 0, rc: 0, ri: 0 };

export function payAndBuild(st, reqW, reqC, reqI, secs, cap, eco, ctx, out) {
    let poolW = st.rw, poolC = st.rc, poolI = st.ri;
    if (ctx.feedUnlimited) {
        out.wait = 0; out.w = cap; out.c = cap; out.i = cap;
        out.rw = poolW; out.rc = poolC; out.ri = poolI;
        return out;
    }
    let w = st.w, c = st.c, i = st.i;
    let rateW = eco.w, rateC = eco.c, rateI = eco.i;
    // Asker payinin kesildigi kalan sure.
    let left = eco.popRate > 0 ? eco.tFull : Infinity;
    // Uretimle birikmesi gereken: maliyetin, havuzdaki odulun karsilamadigi kismi.
    const needW = reqW - poolW, needC = reqC - poolC, needI = reqI - poolI;

    let wait = Math.max(waitFor(w, needW, rateW), waitFor(c, needC, rateC), waitFor(i, needI, rateI));
    if (wait > left) {
        // Ciftlik beklerken doldu: kalan eksik brut gelirle birikir.
        w = grow(w, rateW, left, cap); c = grow(c, rateC, left, cap); i = grow(i, rateI, left, cap);
        rateW = eco.gw; rateC = eco.gc; rateI = eco.gi;
        const more = Math.max(waitFor(w, needW, rateW), waitFor(c, needC, rateC), waitFor(i, needI, rateI));
        w = grow(w, rateW, more, cap); c = grow(c, rateC, more, cap); i = grow(i, rateI, more, cap);
        wait = left + more;
        left = Infinity;
    } else {
        w = grow(w, rateW, wait, cap); c = grow(c, rateC, wait, cap); i = grow(i, rateI, wait, cap);
        left -= wait;
    }

    // Odeme: once depo, eksik kalan odul havuzundan.
    let claim = reqW - w;
    if (claim > 0 && poolW > 0) { if (claim > poolW) claim = poolW; poolW -= claim; w += claim; }
    claim = reqC - c;
    if (claim > 0 && poolC > 0) { if (claim > poolC) claim = poolC; poolC -= claim; c += claim; }
    claim = reqI - i;
    if (claim > 0 && poolI > 0) { if (claim > poolI) claim = poolI; poolI -= claim; i += claim; }
    w -= reqW; c -= reqC; i -= reqI;

    if (secs > left) {
        // Ciftlik insaat sirasinda doldu.
        w = grow(w, rateW, left, cap); c = grow(c, rateC, left, cap); i = grow(i, rateI, left, cap);
        const rest = secs - left;
        w = grow(w, eco.gw, rest, cap); c = grow(c, eco.gc, rest, cap); i = grow(i, eco.gi, rest, cap);
    } else {
        w = grow(w, rateW, secs, cap); c = grow(c, rateC, secs, cap); i = grow(i, rateI, secs, cap);
    }
    out.wait = wait; out.w = w; out.c = c; out.i = i;
    out.rw = poolW; out.rc = poolC; out.ri = poolI;
    return out;
}

// --- Durum -------------------------------------------------------------------
// lv: seviyeler (BKEYS sirasi), w/c/i: depodaki hammadde, rw/rc/ri: cekilmeyi
// bekleyen bina odulleri (odul havuzu), time: gecen saniye,
// pop: binalarin nufusu, army: asker nufusu, ab/as/aw: kisla/ahir/atolyede
// basilan nufus, tb/ts: askere harcanabilecek (ocaklarin birlik karisimina
// yettigi) ve fiilen harcanan hammadde, idle: askere ayrilip harcanamayan payin
// sure karsiligi, prev/move: kuyrugu geri sarmak icin bagli liste.

export function makeState(startLevels) {
    const lv = new Array(NB).fill(0);
    let pop = 0;
    for (let b = 0; b < NB; b++) {
        let lvl = parseInt(startLevels ? startLevels[BKEYS[b]] : 0, 10) || 0;
        lvl = Math.max(0, Math.min(LEVEL[b].max, lvl));
        lv[b] = lvl;
        pop += LEVEL[b].pop[lvl];
    }
    return {
        lv, w: 500, c: 500, i: 400, rw: 0, rc: 0, ri: 0, time: 0, pop,
        army: 0, ab: 0, as: 0, aw: 0, tb: 0, ts: 0, idle: 0,
        prev: null, move: -1, depth: 0
    };
}

const ECO = {};

/**
 * Bir binayi bir seviye yukseltip yeni durumu dondurur; mumkun degilse null.
 * caps verilirse (bina sirasinda tavanlar) tavani asan hamleler de reddedilir.
 */
export function stepBuild(st, b, ctx, caps) {
    const L = LEVEL[b];
    const lv = st.lv;
    const cur = lv[b];
    const target = cur + 1;
    if (target > L.max || (caps && target > caps[b])) return null;
    if (!reqMet(L.req, lv)) return null;

    const reqW = L.w[target], reqC = L.c[target], reqI = L.i[target];
    const cap = WARE[lv[I_WARE]];
    if (reqW > cap || reqC > cap || reqI > cap) return null;

    // Nufus tavani. Kullanici ciftligi asan seviyeler girmis olabilir; nufusu
    // arttirmayan hamleleri (ozellikle ciftligin kendisini) engellemeyiz, yoksa
    // koy kilitlenir ve hicbir kuyruk hedefe ulasamaz.
    const pop = st.pop - L.pop[cur] + L.pop[target];
    if (pop > st.pop && pop + st.army > FARM[lv[I_FARM]]) return null;

    const secs = buildSeconds(b, target, lv[I_HQ], ctx.worldSpeed, ctx.freeFinish);
    if (secs === null) return null;

    const eco = economy(lv, pop, st.army, ctx, ECO);
    const pay = payAndBuild(st, reqW, reqC, reqI, secs, cap, eco, ctx, PAY);
    const wait = pay.wait;

    const lv2 = lv.slice();
    lv2[b] = target;
    const next = {
        lv: lv2, w: pay.w, c: pay.c, i: pay.i, rw: pay.rw, rc: pay.rc, ri: pay.ri,
        time: st.time + wait + secs, pop,
        army: st.army, ab: st.ab, as: st.as, aw: st.aw, tb: st.tb, ts: st.ts, idle: st.idle,
        prev: st, move: b, depth: st.depth + 1
    };
    // Tamamlanan seviyenin odulu havuza girer (depoya degil; tasmaz).
    if (ctx.rewards) { next.rw += L.rewW[target]; next.rc += L.rewC[target]; next.ri += L.rewI[target]; }
    if (ctx.troops) recruit(next, eco, wait + secs, ctx);
    return next;
}

// Kuyruk bittiginde her binanin seviyesi (tavani asan satirlar sayilmaz).
export function endLevels(startLv, queueIdx) {
    const lv = startLv.slice();
    for (const b of queueIdx) if (lv[b] < LEVEL[b].max) lv[b]++;
    return lv;
}

/**
 * Planlayici tablosu icin kuyrugu satir satir isletir. Kati degildir: kosulu
 * tutmayan satir uyarilir ve insa edilmez, sonraki satirlar devam eder.
 * Insa edilmeyen satir hicbir seyi ilerletmez (sure, depo, asker); yoksa hatali
 * bir satir ardindaki gecerli satirlarin saatlerini kaydirirdi.
 *
 * Donen her satirda: zamanlar, maliyet, bekleme, depo/uretim/nufus bilgisi ve
 * uyarilar (storage, missing [[bina, seviye]], farm, max, waiting) bulunur.
 */
export function simulateRows(queue, startLevels, ctx) {
    let st = makeState(startLevels);
    const eco = {};
    const pay = { wait: 0, w: 0, c: 0, i: 0, rw: 0, rc: 0, ri: 0 };

    // Asker uretimi aciksa kuyruk bittiginde binalara gereken yer bos tutulur.
    // Optimizasyon da kendi kuyrugu icin ayni kurali kullanir (optimizeQueue).
    if (ctx.troops) {
        const lvEnd = endLevels(st.lv, queue.map(id => BIDX[id]));
        ctx = { ...ctx, finalRoom: finalRoom(lvEnd) };
    }

    return queue.map((bldgId, index) => {
        const b = BIDX[bldgId];
        const L = LEVEL[b];
        const lv = st.lv;
        const cur = lv[b];
        // Bina zaten maksimumdaysa satir yine cizilir ama insaat yapilmaz.
        const atMax = cur >= L.max;
        const targetLvl = atMax ? L.max : cur + 1;

        const reqW = L.w[targetLvl], reqC = L.c[targetLvl], reqI = L.i[targetLvl];
        const wareCap = WARE[lv[I_WARE]];
        const farmLimit = FARM[lv[I_FARM]];
        const futurePop = st.pop - L.pop[cur] + L.pop[targetLvl];

        // Once engeller: bunlardan biri varsa satir insa edilmez ve beklenmez.
        const warn = { storage: false, missing: [], farm: false, max: false, waiting: false };
        if (reqW > wareCap || reqC > wareCap || reqI > wareCap) warn.storage = true;
        for (const [r, need] of L.req) if (lv[r] < need) warn.missing.push([BKEYS[r], need]);
        // Nufusu arttirmayan insaat (ciftlik, depo...) tavan asilmis olsa da yapilabilir.
        if (futurePop > st.pop && futurePop + st.army > farmLimit) warn.farm = true;
        const secs = atMax ? null : buildSeconds(b, targetLvl, lv[I_HQ], ctx.worldSpeed, ctx.freeFinish);
        if (secs === null) warn.max = true;
        const isWarning = warn.storage || warn.missing.length > 0 || warn.farm || warn.max;

        economy(lv, isWarning ? st.pop : futurePop, st.army, ctx, eco);
        if (ctx.feedUnlimited) { st.w = wareCap; st.c = wareCap; st.i = wareCap; }

        const storedW = Math.floor(st.w), storedC = Math.floor(st.c), storedI = Math.floor(st.i);
        // Satirin basinda cekilmeyi bekleyen odul (odul sistemi kapaliyken hep 0).
        const poolW = Math.floor(st.rw), poolC = Math.floor(st.rc), poolI = Math.floor(st.ri);
        // Hammadde hammadde bekleme (gosterim): depo + odul havuzu maliyeti karsilayana
        // kadar. Depoya sigmayan maliyet sonsuzdur.
        const waitW = reqW > wareCap ? Infinity : ctx.feedUnlimited ? 0 : waitFor(st.w, reqW - st.rw, eco.w);
        const waitC = reqC > wareCap ? Infinity : ctx.feedUnlimited ? 0 : waitFor(st.c, reqC - st.rc, eco.c);
        const waitI = reqI > wareCap ? Infinity : ctx.feedUnlimited ? 0 : waitFor(st.i, reqI - st.ri, eco.i);

        const missingWood = reqW > storedW + poolW ? Math.ceil(reqW - storedW - poolW) : 0;
        const missingClay = reqC > storedC + poolC ? Math.ceil(reqC - storedC - poolC) : 0;
        const missingIron = reqI > storedI + poolI ? Math.ceil(reqI - storedI - poolI) : 0;

        const time = st.time;
        let maxWait, buildTime, startTime, endTime;
        let rewardW = 0, rewardC = 0, rewardI = 0;
        if (isWarning) {
            // Insa edilmeyen satir: sure, depo ve asker oldugu gibi kalir.
            maxWait = warn.storage ? Infinity : 0;
            buildTime = 0;
            startTime = time;
            endTime = time;
        } else {
            // stepBuild ile ayni hesap ve ayni islem sirasi.
            payAndBuild(st, reqW, reqC, reqI, secs, wareCap, eco, ctx, pay);
            maxWait = pay.wait;
            buildTime = secs;
            startTime = time + maxWait;
            endTime = time + maxWait + buildTime;
            warn.waiting = maxWait > 0;

            const lv2 = lv.slice();
            lv2[b] = targetLvl;
            const next = {
                ...st, lv: lv2, w: pay.w, c: pay.c, i: pay.i, rw: pay.rw, rc: pay.rc, ri: pay.ri,
                time: endTime, pop: futurePop
            };
            if (ctx.rewards) {
                rewardW = L.rewW[targetLvl]; rewardC = L.rewC[targetLvl]; rewardI = L.rewI[targetLvl];
                next.rw += rewardW; next.rc += rewardC; next.ri += rewardI;
            }
            if (ctx.troops) recruit(next, eco, maxWait + buildTime, ctx);
            st = next;
        }

        let pts = 0;
        for (let k = 0; k < NB; k++) pts += LEVEL[k].pts[st.lv[k]];

        // Depo ve ciftlik tavani satirin basindaki degerlerdir (eski tabloyla ayni).
        const maxStored = Math.max(storedW, storedC, storedI);
        return {
            index, bldgId, targetLvl, maxWait, buildTime, startTime, endTime,
            pts, reqW, reqC, reqI, waitW, waitC, waitI,
            storedW, storedC, storedI,
            // Bina odulleri: satir basinda bekleyen havuz, bu satirin kazandirdigi odul
            // ve satir bittikten sonraki havuz.
            poolW, poolC, poolI, rewardW, rewardC, rewardI,
            poolAfterW: st.rw, poolAfterC: st.rc, poolAfterI: st.ri,
            // Saniyelik gelir: ocaklar + besleme (askere ayrilan pay dahil).
            rateW: eco.gw, rateC: eco.gc, rateI: eco.gi,
            availPop: Math.max(0, farmLimit - st.pop - Math.floor(st.army)),
            farmLimit,
            availWare: Math.max(0, wareCap - maxStored), wareCap,
            army: st.army, armyByFacility: [st.ab, st.as, st.aw],
            troopBudget: st.tb, troopSpent: st.ts, troopIdle: st.idle,
            warn, isWarning,
            missingWood, missingClay, missingIron
        };
    });
}
