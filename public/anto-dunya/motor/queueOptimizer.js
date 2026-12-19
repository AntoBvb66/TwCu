// Insaat kuyrugu optimizasyonu: verilen bir hedefe en kisa surede ulastiran sira.
//
// LLM degil, deterministik bir arama. Fizik villageSim.js'te; planlayicinin
// tablosu da ayni hesabi kullandigi icin bulunan sure tabloda birebir gorunur.
// Iki asama var:
//
// 1) Isin aramasi (beam search): her derinlikte (kuyruktaki bina sayisi) en umut
//    vadeden durumlari tutar. Siralama skoru f = gecen sure + h(kalan)
//      h = max(kalan zorunlu insa suresi, kalan hammadde ihtiyaci / anlik gelir)
//    Ocak yukseltmek anlik olarak sure kaybettirir ama geliri arttirip h'yi
//    dusurdugu icin arama ocak/depo/ciftlik yatirimini kendisi dengeler.
//    h mevcut ana bina ve ocaklarla hesaplandigi icin kalan sureyi fazla tahmin
//    eder; bu yuzden yalnizca siralamada kullanilir. Dal kesme karari gercek alt
//    sinirla (lowerBound: tavandaki ana bina ve ocaklarla) verilir, yoksa daha
//    cok yatirim yapip toplamda kisa suren dallar yanlislikla elenirdi.
//
// 2) Cilalama (yerel arama): bulunan kuyrukta adimlari ileri/geri tasir, gereksiz
//    adimlari siler, yardimci seviyeler (ana bina/depo/ciftlik/ocak) ekler ve
//    toplam sureyi kisaltan her degisikligi tutar. Isin aramasinin dar
//    penceresinden kacan iyilestirmeleri yakalar (ayni ayarlarda %3-5 daha kisa).
//
// Istege bagli iki bonus ayar (3 dk ucretsiz bitirme, bina odulleri) fizigi
// degistirir; arama o fizikle yapilir. Bonus acikken sonuc, bonusun kapali
// halinde bulunan kuyruktan hicbir zaman kotu olmasin diye kapali hal de cozulur
// ve kuyrugu yeni fizikle yeniden isletilip aday yapilir (bkz. optimizeQueue).
//
// Hedefler (OPTIMIZER_PRESETS):
//   academy  -> akademi 1 (ilk soylu icin bina zinciri)
//   noble    -> akademi + ilk soylunun masrafi (1 altin para + soylu) depoda hazir
//   full     -> koydeki tum binalar maksimum
//   res      -> odun/kil/demir 30
//   military -> ocaklar 30 + asker binalari; gelirin secilen payi bastan sona
//               askere gider ve asker uretimi hic durmamali
//   feed     -> beslemeli koy: tum binalar, hammadde baska koylerden gelir
//   custom   -> kullanicinin girdigi hedef seviyeler

import { db } from './twBuildingData.js';
import {
    BKEYS, BIDX, NB, LEVEL, WARE, FARM,
    I_HQ, I_WOOD, I_CLAY, I_IRON, I_FARM, I_WARE,
    makeSimContext, makeState, stepBuild, buildSeconds, economy, payAndBuild, finalRoom, endLevels
} from './villageSim.js';

// --- HEDEFLER -------------------------------------------------------------

// Akademi 1 icin gereken bina/seviyeler. Zincirdeki tum on kosullar dahil:
// akademi -> ana bina 20, demirci 20, pazar 10
// demirci -> ana bina 5, kisla 1
// pazar   -> ana bina 3, depo 2
export const ACADEMY_GOAL = { hq: 20, smithy: 20, market: 10, barracks: 1, ware: 2, academy: 1 };

// Aramaya girmesine izin verilen binalar. Ahir/atolye/sur/kilise/kule/heykel/
// saklanma akademiye hicbir katki yapmadigi icin arama uzayindan tamamen cikarildi.
// Ocaklar, depo ve ciftlik hedefte olmasa da hedefe hizmet ettigi icin serbest.
const ACADEMY_CAPS = {
    hq: 30, smithy: 20, market: 10, barracks: 1, academy: 1,
    ware: 30, farm: 30, wood: 30, clay: 30, iron: 30
};

// Ilk soylu: akademiye ek olarak 1 altin para (28.000/30.000/25.000) basilir ve
// soylu birimi (40.000/50.000/50.000, 100 nufus) icin hammadde biriktirilir.
// Soylunun 50.000'lik kil/demir maliyeti tek seferde depoya sigmali: depo 20 sart.
// Bu yuzden ocaklar sadece akademi hedefindekinden daha degerli hale gelir.
export const NOBLE_GOAL = { ...ACADEMY_GOAL, ware: 20 };
export const NOBLE_BANK = {
    pop: 100,
    steps: [
        { w: 28000, c: 30000, i: 25000 },
        { w: 40000, c: 50000, i: 50000 }
    ]
};

// Hammadde hedefi: odun/kil/demir 30. Ocaklarin disinda sadece onlari hizlandiran
// ya da mumkun kilan binalar serbest: ana bina (insa suresi indirimi), depo
// (maliyet tavani) ve ciftlik (nufus tavani).
export const RESOURCE_GOAL = { wood: 30, clay: 30, iron: 30 };
const RESOURCE_CAPS = { hq: 30, wood: 30, clay: 30, iron: 30, farm: 30, ware: 30 };

// Tum binalar hedefinde disarida birakilanlar. Kilise ve gozetleme kulesi
// dunyaya ozel binalar; ustelik kilise 3 (12012 nufus) ile kule 20 (11600 nufus)
// birlikte ciftlik 30'un tavanini (23977) astigi icin "hepsi maksimum" koyu
// zaten kurulamaz.
const WORLD_SPECIFIC = ['first_church', 'church', 'watchtower'];

const FULL_GOAL = {};
for (const key in db) if (!WORLD_SPECIFIC.includes(key)) FULL_GOAL[key] = db[key].max;
// Akademi 2 ve 3 yalnizca paket sistemli dunyalarda ise yarar; altin parali
// dunyada (ilk soylu modunun da varsaydigi) tek seviye yeter. 2-3. seviyeler
// 90.000/150.000/60.000 hammadde ve saatlerce insaat ekledigi icin hedefe girmez;
// isteyen Ozel Hedef'ten 3 verebilir.
FULL_GOAL.academy = 1;
export { FULL_GOAL };

// Asker koyu: ocaklar ve ciftlik tam, uretim binalari en ustte. Saldiri koyu
// kocbasi icin atolye, savunma koyu sur ister. Ana bina ve depo yardimci olarak
// serbest; ahir icin gereken ana bina 10 on kosul olarak kendiliginden eklenir.
// Demirci yalnizca birliklerin istedigi kadar: saldirida atolye icin 10,
// savunmada agir atli icin 15. Demirci 20 akademinin on kosulu; akademi hedefte
// olmadigi icin zorlanmaz.
export const MILITARY_GOALS = {
    off: { wood: 30, clay: 30, iron: 30, farm: 30, barracks: 25, stable: 20, workshop: 5, smithy: 10 },
    def: { wood: 30, clay: 30, iron: 30, farm: 30, barracks: 25, stable: 20, smithy: 15, wall: 20 }
};

// Asker modunda ayar yoksa kullanilacak pay (gelirin yuzdesi).
export const DEFAULT_TROOP_SHARE = 30;

// Hedefte olmasa da hedefe hizmet eden yardimci binalar: ana bina insa suresini
// kisaltir, depo maliyet tavanini, ciftlik nufus tavanini acar, ocaklar geliri
// arttirir. Ozel hedefte ve asker modunda bunlar her zaman serbesttir.
const HELPER_CAPS = { hq: 30, ware: 30, farm: 30, wood: 30, clay: 30, iron: 30 };

// Bina odulleri acikken odulu maliyetinden fazla olan ucuz seviyeler: hedefte
// olmasalar da aramaya acilir, kazandiriyorsa plana girerler. Odul her hammadde
// icin en az 150/150/100 oldugundan gizli depo 1-5, sur 1-3, pazar 1-2 ve ictima
// meydani toplamda arti verir; kisla 1 kendi basina eksidedir ama surun on kosulu.
// (Ocak, ciftlik, depo ve ana binanin ilk seviyeleri de artidadir; onlar zaten acik.)
const REWARD_CAPS = { hiding: 5, wall: 3, barracks: 1, market: 2, rally: 1 };

// Her hedefin arama uzayi farkli derinlikte oldugu icin isin genisligi de ayri.
// 300+ seviyelik derin aramalarda genislik kisik tutulmazsa tarayicida dakikalar surer.
export const OPTIMIZER_PRESETS = {
    academy:  { goal: ACADEMY_GOAL, caps: ACADEMY_CAPS, beamWidth: 300, deepBeamWidth: 900 },
    noble:    { goal: NOBLE_GOAL, caps: ACADEMY_CAPS, bank: NOBLE_BANK, beamWidth: 300, deepBeamWidth: 900 },
    full:     { goal: FULL_GOAL, caps: FULL_GOAL, beamWidth: 200, deepBeamWidth: 600 },
    res:      { goal: RESOURCE_GOAL, caps: RESOURCE_CAPS, beamWidth: 300, deepBeamWidth: 900 },
    military: { army: true, beamWidth: 200, deepBeamWidth: 600 },
    feed:     { goal: FULL_GOAL, caps: FULL_GOAL, feed: true, beamWidth: 200, deepBeamWidth: 600 },
    custom:   { beamWidth: 250, deepBeamWidth: 750 }
};

// Hedefe on kosullari ekler: ahir 20 isteyen hedefe kisla 5, demirci 5 ve ana
// bina 10 da girer. Zincirleme on kosullar da (demirci -> kisla) cozulur.
export function withPrerequisites(goal) {
    const out = { ...goal };
    let changed = true;
    while (changed) {
        changed = false;
        for (const key in out) {
            if (!db[key] || !(out[key] > 0)) continue;
            const req = db[key].req;
            for (const r in req) {
                if ((out[r] || 0) < req[r]) { out[r] = req[r]; changed = true; }
            }
        }
    }
    return out;
}

function hasFeed(feed) {
    return !!feed && ((+feed.w || 0) > 0 || (+feed.c || 0) > 0 || (+feed.i || 0) > 0);
}

// --- PLAN --------------------------------------------------------------------
// Hedef, tavanlar ve bitis kosulu tek nesnede; arama ve cilalama bunu okur.

// capLimit (bina sirasinda seviyeler) verilirse tavanlar ona kadar indirilir;
// optimizeQueue asker yerini bulunan kuyrukla tutarli kilmak icin kullanir.
function resolvePlan(mode, preset, opts, start, ctx, capLimit) {
    let goal = opts.goal || preset.goal;
    if (!goal && preset.army) goal = MILITARY_GOALS[ctx.troops ? ctx.troops.profile : 'off'] || MILITARY_GOALS.off;
    if (!goal) return null;
    goal = withPrerequisites(goal);

    let caps = opts.caps || preset.caps;
    if (!caps) {
        caps = { ...goal };
        for (const key in HELPER_CAPS) caps[key] = Math.max(caps[key] || 0, HELPER_CAPS[key]);
    }

    // Bina odulleri: net kazandiran ucuz seviyeler aramaya acilir. Sinirsiz
    // beslemede hammadde zaten beklenmedigi icin gerek yok.
    const rewardOpen = ctx.rewards && !ctx.feedUnlimited;
    if (rewardOpen) {
        caps = { ...caps };
        for (const key in REWARD_CAPS) caps[key] = Math.max(caps[key] || 0, REWARD_CAPS[key]);
    }

    const capArr = new Uint8Array(NB);
    const goalArr = new Uint8Array(NB);
    const goalList = [];
    for (let b = 0; b < NB; b++) {
        const key = BKEYS[b];
        // Baslangic seviyesi tavandan yuksekse o bina kipirdamaz ama dusmez de.
        capArr[b] = Math.max(start.lv[b], Math.min(LEVEL[b].max, caps[key] || 0));
        const target = Math.min(LEVEL[b].max, goal[key] || 0);
        goalArr[b] = target;
        if (target > 0) goalList.push([b, target]);
        if (capLimit) capArr[b] = Math.max(start.lv[b], target, Math.min(capArr[b], capLimit[b]));
    }

    const searchIdx = [];
    for (let b = 0; b < NB; b++) if (capArr[b] > start.lv[b]) searchIdx.push(b);

    // Cilalamada eklenebilecek yardimci seviyeler (tavan izin verdigi surece).
    // Odul sistemi acikken odul binalari da: cilalama kazandirani ekler, kazandirmayani siler.
    const helpers = [I_WOOD, I_CLAY, I_IRON, I_WARE, I_FARM, I_HQ];
    if (rewardOpen) {
        for (const key in REWARD_CAPS) if (!helpers.includes(BIDX[key])) helpers.push(BIDX[key]);
    }
    const helperIdx = helpers.filter(b => capArr[b] > start.lv[b]);

    const plan = {
        mode, goal, goalList, goalArr, capArr, searchIdx, helperIdx,
        bank: preset.bank || null, army: !!preset.army
    };

    if (plan.bank) {
        plan.bankW = 0; plan.bankC = 0; plan.bankI = 0; plan.bankCap = 0;
        for (const s of plan.bank.steps) {
            plan.bankW += s.w; plan.bankC += s.c; plan.bankI += s.i;
            plan.bankCap = Math.max(plan.bankCap, s.w, s.c, s.i);
        }
    }

    // Gercek alt sinir icin en iyi kosullar: ana bina tavandayken insa sureleri
    // ve ocaklar tavandayken gelir (asker payi dusulmeden).
    plan.minSec = buildTable(ctx)[capArr[I_HQ]];
    plan.maxW = ctx.prod[capArr[I_WOOD]] + ctx.feedW;
    plan.maxC = ctx.prod[capArr[I_CLAY]] + ctx.feedC;
    plan.maxI = ctx.prod[capArr[I_IRON]] + ctx.feedI;

    return plan;
}

// Her ana bina seviyesi icin binalarin 0'dan itibaren kumulatif insa suresi
// (dunya hizi, yuvarlama ve ucretsiz bitirme dahil; fizikle ayni fonksiyon).
// table[anaBina][bina][seviye]. Baglam basina bir kez hesaplanir.
function buildTable(ctx) {
    if (ctx.buildTable) return ctx.buildTable;
    const table = [];
    for (let hq = 0; hq <= 30; hq++) {
        const perBuilding = [];
        for (let b = 0; b < NB; b++) {
            const cum = new Float64Array(LEVEL[b].max + 1);
            for (let lvl = 1; lvl <= LEVEL[b].max; lvl++) {
                cum[lvl] = cum[lvl - 1] + (buildSeconds(b, lvl, hq, ctx.worldSpeed, ctx.freeFinish) || 0);
            }
            perBuilding.push(cum);
        }
        table.push(perBuilding);
    }
    ctx.buildTable = table;
    return table;
}

// Asker modunda iki kuyruk da calismali: insaat kuyrugu ve asker uretimi.
// Askere ayrilip harcanamayan hammadde (kisla yok, ahir yetismiyor, demir
// yetmiyor) sureye cevrilip toplama eklenir: "tam koy bu kaybi kac saniyede
// telafi eder" (villageSim: ctx.troops.ref). Ceza hacimle olculdugu icin erken
// oyundaki kucuk gelirin bosa gitmesi ucuz, gec oyundaki buyuk gelirin bosa
// gitmesi pahalidir: plan once ocaklari, gelir buyudukce kisla/ahiri buyutur.
// Ciftlik doluyken asker basilamaz; pay insaata kalir ve ceza yazilmaz.
function wastePenalty(st, plan) {
    return plan.army ? st.idle : 0;
}

function isGoal(st, plan) {
    const lv = st.lv;
    for (const [b, target] of plan.goalList) if (lv[b] < target) return false;
    return true;
}

// --- BITIS SONRASI SURE --------------------------------------------------------

const ECO_T = {};

// Ilk soylu: insaat bitince altin para, sonra soylu birimi icin hammadde birikir.
// Depo maliyeti tek seferde alamiyorsa ya da ciftlikte soyluya yer yoksa sonsuz.
// Her odeme insaatlarla ayni hesabi kullanir (payAndBuild, insaat suresi 0):
// bekleyen bina odulleri de birikime sayilir.
const BANK_ST = { w: 0, c: 0, i: 0, rw: 0, rc: 0, ri: 0 };
const BANK_PAY = { wait: 0, w: 0, c: 0, i: 0, rw: 0, rc: 0, ri: 0 };

function bankSeconds(st, plan, ctx) {
    const lv = st.lv;
    const cap = WARE[lv[I_WARE]];
    if (FARM[lv[I_FARM]] - st.pop - st.army < plan.bank.pop) return Infinity;
    for (const s of plan.bank.steps) if (s.w > cap || s.c > cap || s.i > cap) return Infinity;
    if (ctx.feedUnlimited) return 0;

    const eco = economy(lv, st.pop + plan.bank.pop, st.army, ctx, ECO_T);
    // Birikim boyunca asker uretimi ilerletilmez; insaata kalan gelir sabit sayilir.
    eco.tFull = Infinity;
    let cur = st, t = 0;
    for (const s of plan.bank.steps) {
        const pay = payAndBuild(cur, s.w, s.c, s.i, 0, cap, eco, ctx, BANK_PAY);
        t += pay.wait;
        BANK_ST.w = pay.w; BANK_ST.c = pay.c; BANK_ST.i = pay.i;
        BANK_ST.rw = pay.rw; BANK_ST.rc = pay.rc; BANK_ST.ri = pay.ri;
        cur = BANK_ST;
    }
    return t;
}

// Insaat bittikten sonra hedef icin daha ne kadar beklenir (ilk soyluda birikim).
function terminalSeconds(st, plan, ctx) {
    return plan.bank ? bankSeconds(st, plan, ctx) : 0;
}

// Aramanin karsilastirdigi deger: bitis zamani + bosa giden asker payinin cezasi.
function finalScore(st, plan, ctx) {
    return st.time + terminalSeconds(st, plan, ctx) + wastePenalty(st, plan);
}

// Binalar hazir ama soyluya ciftlikte yer (ya da depoda tavan) yoksa hedefe kac
// saniyelik ciftlik/depo insaati kaldigi. Bu durumlar "sonsuz" sayilip elenirse
// arama bir seviye ciftlik basip hedefi tamamlayamaz. Tavan yetmiyorsa sonsuz.
function bankGapSeconds(st, plan, ctx) {
    const lv = st.lv;

    let farm = lv[I_FARM];
    while (FARM[farm] - st.pop - st.army < plan.bank.pop) {
        if (farm >= plan.capArr[I_FARM]) return Infinity;
        farm++;
    }
    let ware = lv[I_WARE];
    while (WARE[ware] < plan.bankCap) {
        if (ware >= plan.capArr[I_WARE]) return Infinity;
        ware++;
    }
    const cum = buildTable(ctx)[lv[I_HQ]];
    return cum[I_FARM][farm] - cum[I_FARM][lv[I_FARM]] + cum[I_WARE][ware] - cum[I_WARE][lv[I_WARE]];
}

// --- KALAN IS TAHMINI ------------------------------------------------------------
// Beam siralamasi hedefe gercekten yaklastiran hamleleri one alsin diye kalan insa
// suresi ile hammadde toplama suresini birlikte olcer. Mevcut ana bina ve mevcut
// gelirle hesaplanir: gercekci ama iyimser degil, o yuzden dal kesmede kullanilmaz.

function heuristic(st, plan, ctx) {
    const lv = st.lv;
    const cum = buildTable(ctx)[lv[I_HQ]];
    const rewards = ctx.rewards;
    let rest = 0, needW = 0, needC = 0, needI = 0;
    let open = !!plan.bank;
    for (const [b, target] of plan.goalList) {
        const cur = lv[b];
        if (cur >= target) continue;
        open = true;
        const L = LEVEL[b];
        rest += cum[b][target] - cum[b][cur];
        needW += L.cw[target] - L.cw[cur];
        needC += L.cc[target] - L.cc[cur];
        needI += L.ci[target] - L.ci[cur];
        // Kalan hedef seviyeleri insa edildikce odullerini geri verir.
        if (rewards) {
            needW -= L.crewW[target] - L.crewW[cur];
            needC -= L.crewC[target] - L.crewC[cur];
            needI -= L.crewI[target] - L.crewI[cur];
        }
    }
    if (!open) return 0;

    if (plan.bank) { needW += plan.bankW; needC += plan.bankC; needI += plan.bankI; }

    // Asker uretimi aciksa insaata, askerin harcamadigi gelir kalir.
    const eco = ctx.troops ? economy(lv, st.pop, st.army, ctx, ECO_H) : null;

    // Depodaki hammadde (ve bekleyen odul) ihtiyactan dusulur; kalani mevcut
    // gelirle toplamak gerekir.
    let resTime = 0;
    if (!ctx.feedUnlimited) {
        const pw = eco ? eco.w : ctx.prod[lv[I_WOOD]] + ctx.feedW;
        const pc = eco ? eco.c : ctx.prod[lv[I_CLAY]] + ctx.feedC;
        const pi = eco ? eco.i : ctx.prod[lv[I_IRON]] + ctx.feedI;
        let haveW = st.w, haveC = st.c, haveI = st.i;
        if (rewards) { haveW += st.rw; haveC += st.rc; haveI += st.ri; }
        resTime = Math.max(0, (needW - haveW) / pw, (needC - haveC) / pc, (needI - haveI) / pi);
    }

    // Insaat ve toplama es zamanli: surelerin buyugu belirleyici.
    let h = Math.max(rest, resTime);

    // Asker modunda payin su an bosa giden kismi (kisla yok, ahir yetismiyor,
    // demir yetmiyor) kalan sure boyunca da bosa gidecekmis gibi sayilir. Aramanin
    // kislayi/ahiri ancak cezasi birikince degil, onceden gormesi icin.
    if (plan.army && eco && eco.budget > 0) {
        h += h * (eco.budget - eco.spend) / ctx.troops.ref;
    }
    return h;
}

const ECO_H = {};

// Kalan surenin gercek alt siniri: hicbir kuyruk hedefe bundan once varamaz.
// Kalan hedef seviyeleri sirayla insa edilmek zorunda; en iyi halde ana bina
// tavandadir. Kalan hedef maliyeti (ve ilk soylunun birikimi) depodakinin
// uzerine toplanmak zorunda; en iyi halde ocaklar tavandadir ve askere hic pay
// gitmez. Ikisi es zamanli yurudugu icin buyugu alinir.
// Bina odulleri acikken eldeki hammadde en iyimser haliyle sayilir: bekleyen
// odul havuzu, kalan hedef seviyelerinin butun odulleri ve hedefte olmayan ama
// aramaya acik seviyelerin o hammaddede getirebilecegi en fazla net kazanc
// (odul - maliyet, eksi ise 0). Boylece sinir gercek sureyi hicbir zaman asmaz.
function lowerBound(st, plan, ctx) {
    const lv = st.lv;
    const cum = plan.minSec;
    const rewards = ctx.rewards;
    let rest = 0, needW = 0, needC = 0, needI = 0;
    for (const [b, target] of plan.goalList) {
        const cur = lv[b];
        if (cur >= target) continue;
        const L = LEVEL[b];
        rest += cum[b][target] - cum[b][cur];
        needW += L.cw[target] - L.cw[cur];
        needC += L.cc[target] - L.cc[cur];
        needI += L.ci[target] - L.ci[cur];
        if (rewards) {
            needW -= L.crewW[target] - L.crewW[cur];
            needC -= L.crewC[target] - L.crewC[cur];
            needI -= L.crewI[target] - L.crewI[cur];
        }
    }
    if (ctx.feedUnlimited) return rest;
    if (plan.bank) { needW += plan.bankW; needC += plan.bankC; needI += plan.bankI; }

    let haveW = st.w, haveC = st.c, haveI = st.i;
    if (rewards) {
        haveW += st.rw; haveC += st.rc; haveI += st.ri;
        for (const b of plan.searchIdx) {
            const from = lv[b] > plan.goalArr[b] ? lv[b] : plan.goalArr[b];
            const to = plan.capArr[b];
            if (to <= from) continue;
            const L = LEVEL[b];
            haveW += L.cposW[to] - L.cposW[from];
            haveC += L.cposC[to] - L.cposC[from];
            haveI += L.cposI[to] - L.cposI[from];
        }
    }
    return Math.max(rest, (needW - haveW) / plan.maxW, (needC - haveC) / plan.maxC, (needI - haveI) / plan.maxI);
}

function levelKey(lv, idx) {
    let s = '';
    for (let k = 0; k < idx.length; k++) s += String.fromCharCode(48 + lv[idx[k]]);
    return s;
}

function unwind(state) {
    const queue = [];
    for (let s = state; s && s.prev; s = s.prev) queue.push(s.move);
    return queue.reverse();
}

const nextFrame = () => new Promise(resolve => setTimeout(resolve, 0));

// --- CILALAMA (yerel arama) -------------------------------------------------------
// Kuyrugu index dizisi olarak tutar. Her adayi bastan degil, degisikligin
// basladigi yerden simule eder (onceki durumlar onbellekte). Bir aday mevcut en
// iyi degeri gectigi an kesilir: sure ve bosa giden pay hep artar, bitis sonrasi
// sure de eksi olmaz.

// work.steps: simule edilen adim sayaci (cilalama butcesi bununla olculur).
function evalSeq(at, len, from, st0, plan, ctx, bound, work) {
    let st = st0;
    for (let p = from; p < len; p++) {
        work.steps++;
        st = stepBuild(st, at(p), ctx, plan.capArr);
        if (!st || st.time + wastePenalty(st, plan) >= bound) return null;
    }
    if (!isGoal(st, plan)) return null;
    const total = finalScore(st, plan, ctx);
    return total < bound ? { st, total } : null;
}

function prefixStates(q, start, plan, ctx, from, states) {
    for (let k = from; k < q.length; k++) states[k + 1] = stepBuild(states[k], q[k], ctx, plan.capArr);
    states.length = q.length + 1;
    return states;
}

async function polish(queue, start, plan, ctx, deep, onProgress) {
    // Butce sure ile degil simule edilen adim sayisiyla olculur: ayni ayarlar her
    // cihazda ayni kuyrugu verir (normal ayarda masaustunde ~2 sn). Cok yavas
    // cihazlar icin ayrica bir sure siniri var.
    const budgetSteps = deep ? 60e6 : 20e6;
    const hardLimitMs = deep ? 60000 : 20000;
    const window = deep ? 40 : 15;
    const MIN_GAIN = 0.5;
    const t0 = Date.now();
    let lastYield = t0;
    const work = { steps: 0 };
    const withinBudget = () => work.steps < budgetSteps && Date.now() - t0 < hardLimitMs;

    let q = queue.slice();
    let states = prefixStates(q, start, plan, ctx, 0, [start]);
    let final = states[q.length];
    let best = finalScore(final, plan, ctx);
    if (!isFinite(best)) return { queue: q, total: best, state: final };

    const counts = new Uint16Array(NB);
    for (const b of q) counts[b]++;

    const pause = async (pass) => {
        const now = Date.now();
        if (now - lastYield > 40) {
            lastYield = now;
            if (onProgress) onProgress(pass, 0, 'polish');
            await nextFrame();
        }
        return withinBudget();
    };

    const accept = (newQ, from, res) => {
        q = newQ;
        states = prefixStates(q, start, plan, ctx, from, states);
        best = res.total;
        final = states[q.length];
    };

    let improved = true;
    let pass = 0;
    while (improved && withinBudget()) {
        improved = false;
        pass++;

        // 1) Tasima: i. adimi pencere icindeki baska bir siraya al.
        for (let i = 0; i < q.length; i++) {
            const n = q.length;
            const item = q[i];
            let bestRes = null, bestJ = -1;
            const lo = Math.max(0, i - window), hi = Math.min(n - 1, i + window);
            for (let j = lo; j <= hi; j++) {
                if (j === i || q[j] === item) continue;
                let at;
                if (j < i) at = p => (p < j || p > i) ? q[p] : (p === j ? item : q[p - 1]);
                else at = p => (p < i || p > j) ? q[p] : (p === j ? item : q[p + 1]);
                const from = Math.min(i, j);
                const res = evalSeq(at, n, from, states[from], plan, ctx, (bestRes ? bestRes.total : best) - MIN_GAIN, work);
                if (res) { bestRes = res; bestJ = j; }
            }
            if (bestRes) {
                const newQ = q.slice();
                newQ.splice(i, 1);
                newQ.splice(bestJ, 0, item);
                accept(newQ, Math.min(i, bestJ), bestRes);
                improved = true;
            }
            if (!(await pause(pass))) break;
        }

        // 2) Silme: hedefe katkisi olmayan adimlar (ornegin gereksiz bir depo seviyesi).
        for (let i = q.length - 1; i >= 0 && withinBudget(); i--) {
            const n = q.length;
            const res = evalSeq(p => q[p + 1], n - 1, i, states[i], plan, ctx, best - MIN_GAIN, work);
            if (res) {
                counts[q[i]]--;
                const newQ = q.slice();
                newQ.splice(i, 1);
                accept(newQ, i, res);
                improved = true;
            }
            if (!(await pause(pass))) break;
        }

        // 3) Ekleme: araya bir yardimci seviye (ocak/depo/ciftlik/ana bina) koymak
        //    sonradan kazandirdigindan fazla zaman almiyorsa tut.
        for (let j = 0; j <= q.length && withinBudget(); j++) {
            const n = q.length;
            let bestRes = null, bestH = -1;
            for (const h of plan.helperIdx) {
                if (start.lv[h] + counts[h] >= plan.capArr[h]) continue;
                if (j < n && q[j] === h) continue;
                const res = evalSeq(p => p < j ? q[p] : (p === j ? h : q[p - 1]), n + 1, j, states[j], plan, ctx,
                    (bestRes ? bestRes.total : best) - MIN_GAIN, work);
                if (res) { bestRes = res; bestH = h; }
            }
            if (bestRes) {
                counts[bestH]++;
                const newQ = q.slice();
                newQ.splice(j, 0, bestH);
                accept(newQ, j, bestRes);
                improved = true;
            }
            if (!(await pause(pass))) break;
        }
    }

    return { queue: q, total: best, state: final };
}

/**
 * Verilen hedefe en hizli ulasan insaat kuyrugunu hesaplar.
 *
 * @param {object}   opts.startLevels    mevcut bina seviyeleri
 * @param {number}   opts.worldSpeed     dunya hizi
 * @param {number}   opts.mineSpeed      hammadde uretim faktoru
 * @param {string}   [opts.mode]         OPTIMIZER_PRESETS anahtari (varsayilan 'academy')
 * @param {boolean}  [opts.deep]         genis arama (daha iyi sonuc, daha uzun sure)
 * @param {object}   [opts.feed]         baska koylerden saatlik gelen hammadde {w, c, i}
 * @param {boolean}  [opts.feedUnlimited] hammadde hic beklenmesin
 * @param {object}   [opts.troops]       asker uretimi {share: %, profile: 'off'|'def'}
 * @param {boolean}  [opts.freeFinish]   son 3 dakika ucretsiz bitirilsin (varsayilan kapali)
 * @param {boolean}  [opts.buildingRewards] ilk koyun bina odulleri (varsayilan kapali)
 * @param {object}   [opts.goal]         hedef seviyeler (hazir mod yerine; ozel hedef)
 * @param {object}   [opts.caps]         aramaya acik binalar ve tavanlari
 * @param {number}   [opts.beamWidth]    her derinlikte tutulan durum sayisi
 * @param {number}   [opts.maxDepth]     kuyruktaki maksimum bina sayisi
 * @param {boolean}  [opts.polish]       cilalama asamasi (varsayilan acik)
 * @param {function} [onProgress]        (ilerleme, toplam, asama) => void
 *                                        asama 'search': ilerleme yuzde (toplam 100),
 *                                        asama 'polish': cilalama turu (toplam 0)
 * @returns {Promise<{queue: string[], seconds: number, buildSeconds: number,
 *          extraSeconds: number, explored: number, army: object|null,
 *          score: number, searchScore: number} | null>}
 *   seconds: hedefe toplam sure (insaat + ilk soyluda birikim), extraSeconds: birikim,
 *   army: asker uretimi aciksa kuyruk sonundaki asker ve butce kullanimi,
 *   score / searchScore: cilalamadan sonraki / onceki karsilastirma degeri.
 */
export async function optimizeQueue(opts, onProgress) {
    const mode = OPTIMIZER_PRESETS[opts.mode] ? opts.mode : 'academy';
    const preset = OPTIMIZER_PRESETS[mode];

    // Asker modu asker uretimi, besleme modu besleme olmadan anlamsiz; ayar
    // yoksa varsayilanla calisilir (arayuz bunlari zaten acik gonderir).
    const base = {
        worldSpeed: opts.worldSpeed, mineSpeed: opts.mineSpeed,
        feed: opts.feed, feedUnlimited: !!opts.feedUnlimited, troops: opts.troops || null
    };
    if (preset.army && !(base.troops && base.troops.share > 0)) {
        base.troops = { share: DEFAULT_TROOP_SHARE, profile: 'off' };
    }
    if (preset.feed && !base.feedUnlimited && !hasFeed(base.feed)) base.feedUnlimited = true;

    // Bonus ayarlar. Sinirsiz beslemede hammadde beklenmedigi icin bina odulu
    // sureyi degistirmez; orada kapali sayilir (sonuc ayni, bos yere aranmaz).
    const wantFF = !!opts.freeFinish;
    const wantRW = !!opts.buildingRewards && !base.feedUnlimited;

    // Isin aramasi ve cilalama genislikle hep iyilesmez: dar bir isin bazen
    // genisin budadigi bir yolu tutar. Detayli arama, normal aramanin aynisini da
    // calistirip en iyisini aldigi icin normalden hic kotu cikmaz.
    // Ayni sebeple normal arama da iki genislikte calisir (tam ve yarim): sonuc
    // genislige karsi oynak (asker modunda tek genislikle %5'e varan fark olculdu),
    // ikisinin iyisi bu oynakligi buyuk olcude giderir.
    const freshRuns = (count, deep) => {
        if (count === 0) return [];
        if (opts.beamWidth) return [{ width: opts.beamWidth, deep }];
        const runs = [{ width: preset.beamWidth, deep: false }];
        if (count > 1) runs.push({ width: Math.round(preset.beamWidth / 2), deep: false });
        if (deep) runs.push({ width: preset.deepBeamWidth, deep: true });
        return runs;
    };

    // Bonus ayarlar fizigi yalnizca kolaylastirir: ayni kuyruk bonus acikken daha
    // gec bitmez. Ama arama bulussal oldugu icin bonuslu arama tek basina bazen
    // biraz daha uzun bir kuyruk bulur ("ucretsiz bitirmeyi actim, sure uzadi").
    // Bunu onlemek icin her ayar takimi, bir bonusu eksik olan takimlarin sonucunu
    // tohum olarak alir: o kuyruk yeni fizikle isletilip cilalanir ve aday olur.
    // (Asker uretimi acikken "daha gec bitmez" kesin degildir: zamanlama degisince
    // ordu ciftligi baska bir anda doldurur, skor iki yone de oynayabilir. Orada
    // tohum bir guvence degil, yalnizca iyi bir adaydir.)
    //   kapali/kapali : iki genislikte taze arama
    //   yalniz bitirme: tek genislikte taze arama + kapali halin kuyrugu tohum
    //   yalniz odul   : tek genislikte taze arama + kapali halin kuyrugu tohum
    //   ikisi birden  : "yalniz odul" ve "yalniz bitirme" sonuclari tohum
    // Taze arama gerekli: odul erken oyunu bastan kurar; ucretsiz bitirme de hizli
    // dunyalarda (cogu insaat 3 dakikanin altinda) siralamayi degistirir (20x
    // dunyada tohuma gore %3'e varan kazanc olculdu). Ikisi birden acikken iki
    // tohum yeterli; ayrica aramak <= %0,2 kazandiriyor.
    // Detayli arama icin de ayni guvence: bonuslu takimlarda normal aramanin
    // sonucu tohum olur, detayli sonuc normalden kotu cikamaz. (Bonussuz takimda
    // detayli arama normal aramanin iki genisligini zaten icerir.)
    const variantPlan = (ff, rw, deep) => {
        if (!ff && !rw) return { runs: freshRuns(2, deep), seeds: [] };
        const seeds = [];
        if (deep) seeds.push([ff, rw, false]);
        if (ff && rw) {
            seeds.push([false, true, deep], [true, false, deep]);
            return { runs: freshRuns(VARIANT_FRESH.both, deep), seeds };
        }
        seeds.push([false, false, deep]);
        return { runs: freshRuns(rw ? VARIANT_FRESH.rewards : VARIANT_FRESH.finish, deep), seeds };
    };
    const variantKey = (ff, rw, deep) => (ff ? 1 : 0) + (rw ? 2 : 0) + (deep ? 4 : 0);

    // Ilerleme cubugu icin toplam isin aramasi sayisi.
    const prog = { done: 0, total: 0, explored: 0 };
    const counted = new Set();
    const countRuns = (ff, rw, deep) => {
        const key = variantKey(ff, rw, deep);
        if (counted.has(key)) return;
        counted.add(key);
        const vp = variantPlan(ff, rw, deep);
        prog.total += vp.runs.length;
        for (const [sf, sr, sd] of vp.seeds) countRuns(sf, sr, sd);
    };
    countRuns(wantFF, wantRW, !!opts.deep);

    const memo = new Map();
    const variant = async (ff, rw, deep) => {
        const key = variantKey(ff, rw, deep);
        if (memo.has(key)) return memo.get(key);
        const vp = variantPlan(ff, rw, deep);
        const seeds = [];
        for (const [sf, sr, sd] of vp.seeds) {
            const seed = await variant(sf, sr, sd);
            if (seed && seed.queue.length) seeds.push(seed.queue);
        }
        const found = await solveVariant(mode, preset, opts,
            { ...base, freeFinish: ff, buildingRewards: rw }, vp.runs, seeds, deep, prog, onProgress);
        memo.set(key, found);
        return found;
    };

    const best = await variant(wantFF, wantRW, !!opts.deep);
    if (!best) return null;

    const final = best.state;
    const troops = best.ctx.troops;
    return {
        queue: best.queue.map(b => BKEYS[b]),
        seconds: final.time + best.extra,
        buildSeconds: final.time,
        extraSeconds: best.extra,
        explored: prog.explored,
        score: best.score,
        searchScore: best.searchScore,
        army: troops ? {
            pop: final.army,
            byFacility: [final.ab, final.as, final.aw],
            profile: troops.profile,
            budget: final.tb,
            spent: final.ts
        } : null
    };
}

// Bonuslu ayar takimlarinin kendi taze aramasi: kac genislikte (0 = yalniz tohum).
const VARIANT_FRESH = { finish: 1, rewards: 1, both: 0 };

/**
 * Tek bir ayar takimi (fizik) icin en iyi kuyrugu bulur.
 *   runs:  taze isin aramalari [{width, deep}]
 *   seeds: baska bir ayar takimiyla bulunmus kuyruklar (bina index dizileri);
 *          bu fizikle yeniden isletilip aday olur, en iyisi cilalanir
 *   deepPolish: tohumlar detayli aramanin genis penceresiyle cilalansin
 * Donen: { queue, state, score, searchScore, extra, plan, ctx } ya da null.
 */
async function solveVariant(mode, preset, opts, settings, runs, seeds, deepPolish, prog, onProgress) {
    const ctx = makeSimContext(settings);
    const start = makeState(opts.startLevels);

    // Asker uretimi, en son ciftlikte binalara gereken nufusu bos birakir (ciftlik
    // askerle dolup son seviyeleri kilitlemesin). Planlayici tablosu bu yeri
    // kuyrugun bittigi seviyelerden hesaplar; burada da ayni kural gecerli olmali
    // ki onizlemedeki sure ve asker, "Uygula"dan sonra tabloda cikanla birebir
    // ayni olsun. Kuyruk bastan bilinmedigi icin once tavanlara gore tahmin edilir
    // (ana bina/ocaklar tavana cikarsa), sonra bulunan kuyrugun bitis seviyeleri
    // tavan yapilip sonuc yeniden cilalanir; bitis seviyeleri degismeyene kadar.
    // Her planin asker yeri kendi uzerinde durur (plan.room); o planla hesap
    // yapilmadan once baglama yazilir (activate).
    const planFor = (capLimit) => {
        const p = resolvePlan(mode, preset, opts, start, ctx, capLimit);
        if (!p) return null;
        const lvFinal = start.lv.slice();
        for (const [b, target] of p.goalList) if (lvFinal[b] < target) lvFinal[b] = target;
        for (let b = 0; b < NB; b++) lvFinal[b] = Math.max(lvFinal[b], p.capArr[b]);
        p.room = finalRoom(lvFinal);
        return p;
    };
    const activate = (plan) => { ctx.finalRoom = plan.room; };

    const wide = planFor(null);
    if (!wide) return null;
    activate(wide);

    // Ilk soyluda binalar hazir olsa bile ocak/depo yukseltmek birikimi kisaltabilir;
    // orada arama yine calisir. Diger hedeflerde yapilacak bir sey kalmamistir.
    if (isGoal(start, wide) && !wide.bank) {
        const score = finalScore(start, wide, ctx);
        if (!isFinite(score)) return null;
        return { queue: [], state: start, score, searchScore: score, extra: 0, plan: wide, ctx };
    }

    const polished = async (run, deepRun) => {
        if (opts.polish === false) return run;
        activate(run.plan);
        const res = await polish(run.queue, start, run.plan, ctx, deepRun, onProgress);
        if (res.total < run.score) {
            run.queue = res.queue;
            run.state = res.state;
            run.score = res.total;
        }
        return run;
    };

    const searchAll = async (plan, runList) => {
        let bestRun = null;
        for (const r of runList) {
            activate(plan);
            const total = Math.max(1, prog.total);
            const found = await beamSearch(start, plan, ctx, r.width, opts.maxDepth, onProgress,
                Math.min(prog.done, total - 1) / total, 1 / total);
            prog.done++;
            prog.explored += found.explored;
            if (!found.best) continue;

            const run = await polished(
                { queue: unwind(found.best), state: found.best, score: found.score, searchScore: found.score, plan },
                r.deep);
            if (!bestRun || run.score < bestRun.score) bestRun = run;
        }
        return bestRun && isFinite(bestRun.score) ? bestRun : null;
    };
    // Tohumlar ise yaramazsa (ya da daraltilmis tavanla yeniden aramak gerekirse).
    const fallbackRuns = runs.length ? runs : [{ width: opts.beamWidth || preset.beamWidth, deep: false }];

    // Kuyrugu verilen plan ve asker yeriyle bastan isletir; uygulanamiyorsa null.
    // Baska bir fizikte ya da baska bir asker yeriyle bulunmus kuyrukta seviyeye
    // bagli kosullar (on kosul, depo, tavan) ayni kalir; degisebilen tek sey
    // zamanlamadir: ordu ciftligi daha erken doldurup nufus isteyen bir binayi
    // kilitleyebilir. O durumda kuyruktaki siradaki ciftlik seviyesi kilitlenen
    // adimin onune cekilir (seviyeler, dolayisiyla asker yeri degismez) ve
    // yeniden denenir. Donen kuyruk bu onarimlari icerir.
    const replay = (queueIdx, plan) => {
        activate(plan);
        let q = queueIdx;
        for (let repairs = 0; ; repairs++) {
            let st = start, k = 0;
            for (; k < q.length; k++) {
                const next = stepBuild(st, q[k], ctx, plan.capArr);
                if (!next) break;
                st = next;
            }
            if (k === q.length) {
                if (!isGoal(st, plan)) return null;
                const score = finalScore(st, plan, ctx);
                return isFinite(score) ? { queue: q, state: st, score } : null;
            }
            if (!ctx.troops || repairs >= 12 || q[k] === I_FARM) return null;
            const j = q.indexOf(I_FARM, k + 1);
            if (j < 0) return null;
            q = q.slice();
            q.splice(j, 1);
            q.splice(k, 0, I_FARM);
        }
    };

    // Asker yerini adayin kendi kuyruguyla tutarli hale getirir. Cilalama
    // kuyruktaki seviyeleri degistirirse (bir yardimci seviye silinir/eklenir)
    // asker yeri de degisir ve skor yeniden hesaplanir; yeni skor oncekinden kotu
    // olabilir. Bu yuzden yol boyunca gorulen en iyi TUTARLI hal dondurulur.
    const settle = async (run) => {
        if (!ctx.troops) return run;
        let bestSeen = null;
        const note = (r) => { if (!bestSeen || r.score < bestSeen.score) bestSeen = r; };
        for (let round = 0; round < 6; round++) {
            const lvEnd = endLevels(start.lv, run.queue);
            if (finalRoom(lvEnd) === run.plan.room) { note(run); break; }

            const plan = planFor(lvEnd);
            if (!plan) break;
            // Cogu zaman ayni kuyruk yeni asker yeriyle de gecerlidir; yalnizca
            // yeniden cilalanir. Gecersizse (ciftlik askerle dolup bir seviyeyi
            // kilitlediyse) daraltilmis tavanlarla bastan aranir.
            let next = null;
            const again = replay(run.queue, plan);
            if (again) {
                const fixed = { queue: again.queue, state: again.state, score: again.score, searchScore: run.searchScore, plan };
                note({ ...fixed });
                next = await polished(fixed, deepPolish);
            } else {
                next = await searchAll(plan, fallbackRuns);
            }
            // Daraltilmis tavanlarla cozum yoksa o ana kadarki sonuc kalir.
            if (!next) break;
            run = next;
        }
        return bestSeen || run;
    };

    let best = null;
    const consider = (run) => {
        if (run && isFinite(run.score) && (!best || run.score < best.score)) best = run;
    };

    if (runs.length) {
        const run = await searchAll(wide, runs);
        if (run) consider(await settle(run));
    }

    // Tohumlar once oldugu gibi bu fizikle isletilir (ucuz): her biri gecerli ve
    // tutarli bir adaydir, "bonus acikken daha kotu olmaz" guvencesi buradan gelir.
    // Sonra yalnizca en iyisi cilalanir; odulsuz bir kuyrugu odullu fizige
    // uyarlamak pahalidir ve odullu tohum varken gereksizdir.
    let bestSeed = null;
    for (const seed of seeds) {
        // Asker uretiminde tohum kendi bitis seviyelerinin asker yeriyle isletilir
        // (tabloda da oyle gorunecek); digerlerinde genis planla, cilalama yeni
        // yardimci seviyeler ekleyebilsin diye.
        let plan = wide;
        if (ctx.troops) {
            plan = planFor(endLevels(start.lv, seed));
            if (!plan) continue;
        }
        const again = replay(seed, plan);
        if (!again) continue;
        const raw = { queue: again.queue, state: again.state, score: again.score, searchScore: again.score, plan };
        consider(raw);
        if (!bestSeed || raw.score < bestSeed.score) bestSeed = raw;
    }
    if (bestSeed) consider(await settle(await polished({ ...bestSeed }, deepPolish)));

    if (!best && !runs.length) {
        const run = await searchAll(wide, fallbackRuns);
        if (run) consider(await settle(run));
    }
    if (!best) return null;

    activate(best.plan);
    best.extra = terminalSeconds(best.state, best.plan, ctx);
    best.ctx = ctx;
    return best;
}

// Isin aramasi. Ilerleme cubugu birden fazla aramaya bolunebilsin diye
// progressFrom/progressSpan (0-1) ile hangi dilimi doldurdugunu bilir.
async function beamSearch(start, plan, ctx, beamWidth, depthLimit, onProgress, progressFrom, progressSpan) {
    // Her adim tek seviye yukselttigi icin kuyruk en fazla "aramaya acik tum
    // seviyeler" kadar uzayabilir; derinlik sinirini tavanlardan turetiyoruz.
    let maxDepth = depthLimit;
    if (!maxDepth) {
        maxDepth = 0;
        for (const b of plan.searchIdx) maxDepth += plan.capArr[b] - start.lv[b];
    }

    let frontier = [start];
    let best = null;
    let bestTotal = Infinity;
    let explored = 0;

    if (isGoal(start, plan)) {
        best = start;
        bestTotal = finalScore(start, plan, ctx);
    }

    for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
        // Ayni seviye tablosuna ulasan durumlardan sadece en iyisini tutariz.
        const seen = new Map();

        for (const state of frontier) {
            for (const b of plan.searchIdx) {
                const next = stepBuild(state, b, ctx, plan.capArr);
                if (!next) continue;
                explored++;

                let f;
                if (isGoal(next, plan)) {
                    const total = finalScore(next, plan, ctx);
                    if (total < bestTotal) { best = next; bestTotal = total; }
                    // Ilk soyluda hedefteki durum da genislemeye devam eder: biraz daha
                    // ocak/depo birikimi kisaltip toplami dusurebilir. Bu durumlar kendi
                    // gercek toplamlariyla siralanir ve budanmaz; tek bir ocak bazen
                    // tek basina kazandirmaz (darbogaz baska hammaddededir) ama
                    // birkaci birlikte kazandirir.
                    if (!plan.bank) continue;
                    f = total;
                    if (!isFinite(f)) {
                        // Binalar tamam ama soyluya ciftlikte yer yok: eksik ciftlik
                        // insaati + birikim tahminiyle siralanir ki dal ciftligi
                        // basip hedefi tamamlayabilsin.
                        const gap = bankGapSeconds(next, plan, ctx);
                        if (!isFinite(gap)) continue;
                        f = next.time + wastePenalty(next, plan) + gap + heuristic(next, plan, ctx);
                    }
                } else {
                    // Elimizde bir cozum varsa, ondan daha iyi olamayacak dallari kes.
                    // Karar gercek alt sinirla verilir; siralama tahmini (heuristic)
                    // kalan sureyi fazla gosterdigi icin iyi dallari da keserdi.
                    const base = next.time + wastePenalty(next, plan);
                    if (bestTotal < Infinity && base + lowerBound(next, plan, ctx) >= bestTotal) continue;
                    f = base + heuristic(next, plan, ctx);
                }

                const key = levelKey(next.lv, plan.searchIdx);
                const rival = seen.get(key);
                if (!rival || f < rival.f) seen.set(key, { state: next, f });
            }
        }

        frontier = [...seen.values()].sort((a, b) => a.f - b.f)
            .slice(0, beamWidth)
            .map(entry => entry.state);

        // Her 5 derinlikte bir olay dongusune don, arayuz donmasin.
        if (onProgress && depth % 5 === 0) {
            onProgress(Math.round(100 * (progressFrom + progressSpan * depth / maxDepth)), 100, 'search');
            await nextFrame();
        }
    }

    return { best: isFinite(bestTotal) ? best : null, score: bestTotal, explored };
}
