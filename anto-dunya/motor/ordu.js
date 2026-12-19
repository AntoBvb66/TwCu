/* =====================================================================
 * ANTO PLANLAYICI MOTORU
 * Bir dunyanin ayarlarindan (hiz, hammadde carpani, temizlik, okcu) ve
 * hedeften (tarz, sure, birlik sayilari) koy gelisim plani uretir ya da
 * verilen bir plan kodunu zamana gore simule eder.
 * Cikti, Anto Oto Ana Bina betiginin okudugu plan kodudur:
 *   {"antoPlan":1,"name":"..","batch":10,"queue":["wood","U","axe:50","R:axe",..],"goal":{..}}
 * Tarayicida ve node'da ayni sekilde calisir (DOM kullanmaz).
 * Not: insaat sureleri oyunun tablosundandir; asker / arastirma sureleri ve
 * temizlik geliri tahminidir.
 * ===================================================================== */
const AntoMotor = (function () {
    'use strict';

    /** Insaat sureleri (hiz 1, Ana Bina etkisi yok): seviye -> [sutun] saniye */
    var BT = {"1":[7,14,45,45,900,20400,99,33800,45,9,11,20,7,7,8,9,8,14,30000,1,27],"2":[7,14,45,45,null,24480,99,33800,45,null,null,20,7,7,8,9,8,14,30000,1,27],"3":[145,291,969,969,null,29376,2132,40560,969,null,null,436,145,145,174,194,165,291,30000,1,581],"4":[450,901,3002,3002,null,null,6604,null,3002,null,null,1351,450,450,540,600,510,901,30000,1,1801],"5":[861,1722,5741,5741,null,null,12630,null,5741,null,null,2583,861,861,1033,1148,976,1722,30000,1,3444],"6":[1357,2714,9047,9047,null,null,19903,null,9047,null,null,4071,1357,1357,1628,1809,1538,2714,30000,1,5428],"7":[1943,3886,12952,12952,null,null,28495,null,12952,null,null,5828,1943,1943,2331,2590,2202,3886,30000,1,7771],"8":[2631,5263,17543,17543,null,null,38595,null,17543,null,null,7894,2631,2631,3158,3509,2982,5263,30000,1,10526],"9":[3443,6885,22951,22951,null,null,50493,null,22951,null,null,10328,3443,3443,4131,4590,3902,6885,30000,1,13771],"10":[4399,8798,29326,29326,null,null,64516,null,29326,null,null,13197,4399,4399,5279,5865,4985,8798,30000,1,17595],"11":[5537,11075,36915,36915,null,null,81214,null,36915,null,null,16612,5537,5537,6645,7383,6276,null,30000,1,22149],"12":[6894,13788,45960,45960,null,null,101112,null,45960,null,null,20682,6894,6894,8273,9192,7813,null,30000,1,27576],"13":[8498,16996,56654,56654,null,null,124639,null,56654,null,null,25494,8498,8498,10198,11331,9631,null,30000,1,33992],"14":[10408,20816,69387,69387,null,null,152652,null,69387,null,null,31224,10408,10408,12490,13877,11796,null,30000,1,41632],"15":[12678,25355,84517,84517,null,null,185937,null,84517,null,null,38033,12678,12678,15213,16903,14368,null,30000,1,50710],"16":[15379,30758,102525,null,null,null,225556,null,102525,null,null,46136,15379,15379,18455,20505,17429,null,30000,1,61515],"17":[18589,37178,123926,null,null,null,272637,null,123926,null,null,55767,18589,18589,22307,24785,21067,null,30000,1,74356],"18":[22409,44817,149391,null,null,null,328660,null,149391,null,null,67226,22409,22409,26890,29878,25396,null,30000,1,89635],"19":[26948,53896,179652,null,null,null,395235,null,179652,null,null,80843,26948,26948,32337,35930,30541,null,30000,1,107791],"20":[32341,64682,215606,null,null,null,474333,null,215606,null,null,97023,32341,32341,38809,43121,36653,null,30000,1,129364],"21":[38753,77507,null,null,null,null,null,null,null,null,null,116260,38753,38753,46504,51671,43920,null,30000,1,null],"22":[46360,92721,null,null,null,null,null,null,null,null,null,139081,46360,46360,55632,61814,52542,null,30000,1,null],"23":[55396,110793,null,null,null,null,null,null,null,null,null,166189,55396,55396,66476,73862,62783,null,30000,1,null],"24":[66121,132242,null,null,null,null,null,null,null,null,null,198364,66121,66121,79345,88162,74937,null,30000,1,null],"25":[78852,157703,null,null,null,null,null,null,null,null,null,236555,78852,78852,94622,105136,89365,null,30000,1,null],"26":[93968,null,null,null,null,null,null,null,null,null,null,null,93968,93968,112761,125290,106497,null,30000,1,null],"27":[111906,null,null,null,null,null,null,null,null,null,null,null,111906,111906,134287,149208,126827,null,30000,1,null],"28":[133073,null,null,null,null,null,null,null,null,null,null,null,133073,133073,159688,177431,150816,null,30000,1,null],"29":[158237,null,null,null,null,null,null,null,null,null,null,null,158237,158237,189884,210982,179335,null,30000,1,null],"30":[188055,null,null,null,null,null,null,null,null,null,null,null,188055,188055,225665,250739,213128,null,30000,1,null]};

    var BLD = {
        hq:           { ad: 'Ana Bina',         max: 30, w: [90, 1.26],    c: [80, 1.275],   i: [70, 1.26],    p: [5, 1.17],    pts: 10,  req: {},                                 ti: 0,  base: 1 },
        barracks:     { ad: 'Kışla',            max: 25, w: [200, 1.26],   c: [170, 1.28],   i: [90, 1.26],    p: [7, 1.17],    pts: 16,  req: { hq: 3 },                          ti: 1,  base: 0 },
        stable:       { ad: 'Ahır',             max: 20, w: [270, 1.26],   c: [240, 1.28],   i: [260, 1.26],   p: [8, 1.17],    pts: 20,  req: { hq: 10, barracks: 5, smithy: 5 }, ti: 2,  base: 0 },
        workshop:     { ad: 'Atölye',           max: 15, w: [300, 1.26],   c: [240, 1.28],   i: [260, 1.26],   p: [8, 1.17],    pts: 24,  req: { hq: 10, smithy: 10 },             ti: 3,  base: 0 },
        first_church: { ad: 'İlk Kilise',       max: 1,  w: [160, 1.26],   c: [200, 1.28],   i: [50, 1.26],    p: [5, 1.55],    pts: 10,  req: {},                                 ti: 4,  base: 0 },
        church:       { ad: 'Kilise',           max: 3,  w: [16000, 1.26], c: [20000, 1.28], i: [5000, 1.26],  p: [5000, 1.55], pts: 10,  req: { hq: 5, farm: 5 },                 ti: 5,  base: 0 },
        watchtower:   { ad: 'Gözetleme Kulesi', max: 20, w: [12000, 1.17], c: [14000, 1.17], i: [10000, 1.18], p: [500, 1.18],  pts: 42,  req: { hq: 5, farm: 5 },                 ti: 6,  base: 0 },
        academy:      { ad: 'Akademi',          max: 3,  w: [15000, 2],    c: [25000, 2],    i: [10000, 2],    p: [80, 1.17],   pts: 512, req: { hq: 20, smithy: 20, market: 10 }, ti: 7,  base: 0 },
        smithy:       { ad: 'Demirci',          max: 20, w: [220, 1.26],   c: [180, 1.275],  i: [240, 1.26],   p: [20, 1.17],   pts: 19,  req: { hq: 5, barracks: 1 },             ti: 8,  base: 0 },
        rally:        { ad: 'İçtima Meydanı',   max: 1,  w: [10, 1.26],    c: [40, 1.275],   i: [30, 1.26],    p: [0, 1.17],    pts: 0,   req: {},                                 ti: 9,  base: 1 },
        statue:       { ad: 'Heykel',           max: 1,  w: [220, 1.26],   c: [220, 1.275],  i: [220, 1.26],   p: [10, 1.17],   pts: 24,  req: {},                                 ti: 10, base: 0 },
        market:       { ad: 'Pazar',            max: 25, w: [100, 1.26],   c: [100, 1.275],  i: [100, 1.26],   p: [20, 1.17],   pts: 10,  req: { hq: 3, ware: 2 },                 ti: 11, base: 0 },
        wood:         { ad: 'Odun Kampı',           max: 30, w: [50, 1.25],    c: [60, 1.275],   i: [40, 1.245],   p: [5, 1.155],   pts: 6,   req: {},                                 ti: 12, base: 0 },
        clay:         { ad: 'Kil Ocağı',        max: 30, w: [65, 1.27],    c: [50, 1.265],   i: [40, 1.24],    p: [10, 1.14],   pts: 6,   req: {},                                 ti: 13, base: 0 },
        iron:         { ad: 'Demir Madeni',     max: 30, w: [75, 1.252],   c: [65, 1.275],   i: [70, 1.24],    p: [10, 1.17],   pts: 6,   req: {},                                 ti: 14, base: 0 },
        farm:         { ad: 'Çiftlik',          max: 30, w: [45, 1.3],     c: [40, 1.32],    i: [30, 1.29],    p: [0, 1],       pts: 5,   req: {},                                 ti: 15, base: 1 },
        ware:         { ad: 'Depo',             max: 30, w: [60, 1.265],   c: [50, 1.27],    i: [40, 1.245],   p: [0, 1.15],    pts: 6,   req: {},                                 ti: 16, base: 1 },
        hiding:       { ad: 'Gizli Depo',       max: 10, w: [50, 1.25],    c: [60, 1.25],    i: [50, 1.25],    p: [2, 1.17],    pts: 5,   req: {},                                 ti: 17, base: 0 },
        wall:         { ad: 'Duvar',              max: 20, w: [50, 1.26],    c: [100, 1.275],  i: [20, 1.26],    p: [5, 1.17],    pts: 8,   req: { barracks: 1 },                    ti: 20, base: 0 }
    };
    var BKEYS = Object.keys(BLD);
    var RES = ['wood', 'clay', 'iron'];

    /** Birlikler: maliyet [o,k,d], nufus, egitim suresi (hiz 1, bina sv 1, sn; tahmini), bina, gereksinim, tasima, arastirma maliyeti */
    var UNI = {
        spear:    { ad: 'Mızrakçı',     c: [50, 30, 10],    p: 1, s: 1020, b: 'barracks', req: { barracks: 1 },                carry: 25, tech: null },
        sword:    { ad: 'Kılıç Ustası', c: [30, 30, 70],    p: 1, s: 1500, b: 'barracks', req: { barracks: 1, smithy: 1 },     carry: 15, tech: [170, 150, 20] },
        axe:      { ad: 'Baltacı',      c: [60, 30, 40],    p: 1, s: 1320, b: 'barracks', req: { barracks: 1, smithy: 2 },     carry: 10, tech: [700, 840, 820] },
        archer:   { ad: 'Okçu',         c: [100, 30, 60],   p: 1, s: 1800, b: 'barracks', req: { barracks: 5, smithy: 5 },     carry: 10, tech: [640, 560, 740], okcu: true },
        spy:      { ad: 'Casus',        c: [50, 50, 20],    p: 2, s: 900,  b: 'stable',   req: { stable: 1 },                  carry: 0,  tech: [560, 480, 480] },
        light:    { ad: 'Hafif Atlı',   c: [125, 100, 250], p: 4, s: 1800, b: 'stable',   req: { stable: 3 },                  carry: 80, tech: [2200, 2400, 2000] },
        marcher:  { ad: 'Atlı Okçu',    c: [250, 100, 150], p: 5, s: 2700, b: 'stable',   req: { stable: 5 },                  carry: 50, tech: [3000, 2400, 2000], okcu: true },
        heavy:    { ad: 'Ağır Atlı',    c: [200, 150, 600], p: 6, s: 3600, b: 'stable',   req: { stable: 10, smithy: 15 },     carry: 50, tech: [3000, 2400, 2000] },
        ram:      { ad: 'Şahmerdan',    c: [300, 200, 200], p: 5, s: 4800, b: 'workshop', req: { workshop: 1 },                carry: 0,  tech: [1200, 1600, 800] },
        catapult: { ad: 'Mancınık',     c: [320, 400, 100], p: 8, s: 7200, b: 'workshop', req: { workshop: 2, smithy: 12 },    carry: 0,  tech: [1600, 2000, 1200] }
    };
    var UKEYS = Object.keys(UNI);
    var RECRUIT_B = ['barracks', 'stable', 'workshop'];

    /** Temizlik: yuk carpani ve kilit acma maliyeti */
    var SCAV_F = [0.10, 0.25, 0.50, 0.75];
    var SCAV_UNLOCK = [[25, 30, 25], [250, 300, 250], [1000, 1200, 1000], [10000, 12000, 10000]];

    /** Tarz hazirlari: tam bir koyun birlik dagilimi (azami modda oran olarak kullanilir) */
    var TARZ = {
        saldiri: { ad: 'Saldırı', sur: 0,  birlik: { axe: 6000, light: 2500, ram: 300, spy: 100 }, okcuEk: { marcher: 500 } },
        savunma: { ad: 'Savunma', sur: 20, birlik: { spear: 8000, sword: 8000, spy: 100 },          okcuEk: { archer: 3000 }, okcuAz: { sword: 5000 } },
        karisik: { ad: 'Karışık', sur: 15, birlik: { spear: 3000, sword: 1500, axe: 3000, light: 1000, spy: 100, ram: 100 }, okcuEk: { archer: 1000 } }
    };

    // ------------------------------------------------------------------ yardimcilar
    var lvlVal = function (b, f, l) { return l <= 0 ? 0 : Math.round(b * Math.pow(f, l - 1)); };
    function bCost(k, l) { var d = BLD[k]; return [lvlVal(d.w[0], d.w[1], l), lvlVal(d.c[0], d.c[1], l), lvlVal(d.i[0], d.i[1], l)]; }
    function bPop(k, l) { var d = BLD[k]; return lvlVal(d.p[0], d.p[1], l); }
    function bPts(k, l) { return lvlVal(BLD[k].pts, 1.2, l); }
    function prod(l) { return l <= 0 ? 5 : Math.round(30 * Math.pow(1.163118, l - 1)); }
    function farmCap(l) { return l <= 0 ? 0 : Math.round(240 * Math.pow(1.172103, l - 1)); }
    function wareCap(l) { return l <= 0 ? 1000 : Math.round(1000 * Math.pow(1.2294934, l - 1)); }
    function sum3(a) { return a[0] + a[1] + a[2]; }

    function sureMetni(sn) {
        sn = Math.max(0, Math.round(sn));
        var g = Math.floor(sn / 86400), s = Math.floor((sn % 86400) / 3600), d = Math.floor((sn % 3600) / 60);
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        return (g ? g + 'g ' : '') + pad(s) + ':' + pad(d);
    }

    /** Dunya ayarlarini tamamlar */
    function dunya(w) {
        w = w || {};
        var o = {
            hiz: Math.max(0.1, +w.hiz || 1),
            hamCarpan: Math.max(0.1, +w.hamCarpan || 1),
            temizlik: w.temizlik !== false,
            okcu: !!w.okcu,
            bas: w.bas || null,
            basHam: w.basHam || [500, 500, 400]
        };
        o.resMul = o.hiz * o.hamCarpan;
        o.scavFactor = Math.pow(o.hiz, -0.55);
        return o;
    }

    /** Esit sureli temizlikte saatlik toplam ganimet (3 hammadde toplami) */
    function scavSaatlik(kap, acik, factor) {
        if (kap <= 0 || acik <= 0) return 0;
        var loot = function (T, k) {
            var x = T / factor - 1800;
            if (x <= 0) return 0;
            return Math.sqrt(Math.pow(x, 1 / 0.45) / 100);
        };
        var ihtiyac = function (T) { var s = 0; for (var k = 0; k < acik; k++) s += loot(T, k) / SCAV_F[k]; return s; };
        var lo = 1800 * factor, hi = lo + 3600;
        while (ihtiyac(hi) < kap && hi < 1e8) hi *= 2;
        for (var it = 0; it < 50; it++) { var mid = (lo + hi) / 2; if (ihtiyac(mid) < kap) lo = mid; else hi = mid; }
        var top = 0;
        for (var k2 = 0; k2 < acik; k2++) top += loot(hi, k2);
        return top / hi * 3600;
    }

    // ------------------------------------------------------------------ durum
    function yeniDurum(W) {
        var lv = {};
        BKEYS.forEach(function (k) { lv[k] = BLD[k].base || 0; });
        if (W.bas) Object.keys(W.bas).forEach(function (k) { if (BLD[k]) lv[k] = Math.max(0, Math.min(BLD[k].max, +W.bas[k] || 0)); });
        var st = {
            t: 0, r: W.basHam.slice(), lv: lv,
            bq: { end: 0, key: null }, rs: { end: 0, u: null },
            rq: { barracks: 0, stable: 0, workshop: 0 },
            tech: { spear: true }, scav: 0,
            ord: {}, done: {}, bekleyen: [],
            popB: 0, puan: 0,
            q: [], adim: [], gun: [],
            uyari: []
        };
        UKEYS.forEach(function (u) { st.ord[u] = 0; st.done[u] = 0; });
        BKEYS.forEach(function (k) { st.popB += bPop(k, lv[k]); st.puan += bPts(k, lv[k]); });
        return st;
    }
    function popKullanilan(st) {
        var p = st.popB;
        UKEYS.forEach(function (u) { p += st.ord[u] * UNI[u].p; });
        return p;
    }
    function oranlar(st, W) {
        var kap = 0;
        UKEYS.forEach(function (u) { kap += st.done[u] * UNI[u].carry; });
        var scav = W.temizlik ? scavSaatlik(kap, st.scav, W.scavFactor) / 3 : 0;
        return [prod(st.lv.wood) * W.resMul + scav, prod(st.lv.clay) * W.resMul + scav, prod(st.lv.iron) * W.resMul + scav];
    }
    function birimHazir(st, u) {
        var d = UNI[u];
        for (var k in d.req) if (st.lv[k] < d.req[k]) return false;
        return !!st.tech[u];
    }
    function birimGerekLeriTamam(st, u) {
        var d = UNI[u];
        for (var k in d.req) if (st.lv[k] < d.req[k]) return false;
        return true;
    }
    function binaGerekTamam(st, k) {
        var r = BLD[k].req;
        for (var x in r) if (st.lv[x] < r[x]) return false;
        return true;
    }
    function egitimSuresi(W, st, u) {
        var b = UNI[u].b;
        return UNI[u].s * Math.pow(1.06, -(Math.max(1, st.lv[b]) - 1)) / W.hiz;
    }
    function insaatSuresi(W, st, k) {
        var l = st.lv[k] + 1;
        var row = BT[l];
        var base = row ? row[BLD[k].ti] : null;
        if (!base) return null;
        return base * Math.pow(1.05, -Math.max(1, st.lv.hq)) / W.hiz;
    }

    // ------------------------------------------------------------------ simulasyon cekirdegi
    /**
     * Politika (pol) arayuzu:
     *   pol.bina(st)       -> siradaki bina anahtari ya da null (yan etkisiz olmali)
     *   pol.binaBasladi(st, k)
     *   pol.arastirma(st)  -> arastirilacak birim ya da null
     *   pol.kilit(st)      -> true ise siradaki temizlik secenegi acilsin
     *   pol.asker(st, b)   -> { u, max } ya da null: bu binada basilacak birim
     *   pol.bitti(st)      -> true ise simulasyon erken biter
     */
    function simule(W, pol, Tson, kayit, Tolc) {
        var st = yeniDurum(W);
        Tolc = Tolc || Tson;
        st.doneT = null;
        var tick = Math.max(60, 900 / W.hiz);
        var H = Math.max(900, 7200 / W.hiz);
        var rate = oranlar(st, W);
        var nextDay = 86400;
        var bekleyenBina = null;
        var sonBinaTok = -1;
        var bekleyenAsker = {};                   // birim -> son bina adimindan beri basilan

        var asNot = function (tur, metin, ek) {
            if (!kayit) return;
            st.adim.push({ t: st.t, tur: tur, metin: metin, ek: ek || '' });
        };
        var askerTokenBosalt = function () {
            UKEYS.forEach(function (u) {
                if (bekleyenAsker[u] > 0) { st.q.push(u + ':' + bekleyenAsker[u]); bekleyenAsker[u] = 0; }
            });
        };
        var depo = function () { return wareCap(st.lv.ware); };
        var yeterli = function (c, rez) {
            for (var k = 0; k < 3; k++) if (st.r[k] - (rez ? rez[k] : 0) < c[k] - 1e-6) return false;
            return true;
        };
        var harca = function (c) { for (var k = 0; k < 3; k++) st.r[k] -= c[k]; };
        var ilerle = function (dt) {
            if (dt <= 0) return;
            var cap = depo();
            for (var k = 0; k < 3; k++) st.r[k] = Math.min(cap, st.r[k] + rate[k] * dt / 3600);
            st.t += dt;
            // biten askerler
            var degisti = false;
            if (st.bekleyen.length) {
                var kalan = [];
                for (var i = 0; i < st.bekleyen.length; i++) {
                    var b = st.bekleyen[i];
                    if (b.end <= st.t + 1e-6) { st.done[b.u] += b.n; degisti = true; } else kalan.push(b);
                }
                st.bekleyen = kalan;
            }
            if (st.bq.key && st.bq.end <= st.t + 1e-6) {
                var k2 = st.bq.key;
                st.lv[k2]++;
                st.bq.key = null;
                degisti = true;
            }
            if (st.rs.u && st.rs.end <= st.t + 1e-6) { st.tech[st.rs.u] = true; st.rs.u = null; }
            if (!st.doneT && st.t >= Tolc - 1e-6) { st.doneT = {}; UKEYS.forEach(function (u) { st.doneT[u] = st.done[u]; }); st.puanT = st.puan; st.akademiT = st.lv.academy; st.surT = st.lv.wall; }
            if (degisti) rate = oranlar(st, W);
            while (kayit && st.t >= nextDay) {
                st.gun.push(gunOzeti(st, nextDay));
                nextDay += 86400;
            }
        };
        /** Siradaki binaya ayrilmasi gereken hammadde (kuyruk bosalana kadar gelecek uretim dusulur) */
        var rezerv = function () {
            var k = bekleyenBina || (st.t >= st.bq.end ? null : pol.bina(st, true));
            if (!k || st.lv[k] >= BLD[k].max) return [0, 0, 0];
            var c = bCost(k, st.lv[k] + 1 + (st.bq.key === k ? 1 : 0));
            var bos = Math.max(0, st.bq.end - st.t) / 3600;
            return [Math.max(0, c[0] - rate[0] * bos), Math.max(0, c[1] - rate[1] * bos), Math.max(0, c[2] - rate[2] * bos)];
        };

        /** Temizlik secenegi acmayi dener */
        var temizlikDene = function () {
            if (!W.temizlik || st.scav >= 4 || !pol.kilit(st)) return false;
            var kc = SCAV_UNLOCK[st.scav];
            if (!yeterli(kc, st.scav >= 3 ? rezerv() : null)) return false;
            harca(kc); st.scav++; rate = oranlar(st, W);
            askerTokenBosalt();
            st.q.push('U');
            asNot('temizlik', 'Temizlik ' + st.scav + '. seçenek açılır');
            if (pol.kilitAcildi) pol.kilitAcildi(st);
            return true;
        };
        /** Arastirma: basladiysa true, istenip yetmiyorsa birim adi, yoksa null */
        var arastirmaDene = function () {
            if (st.rs.u || st.lv.smithy < 1) return null;
            var u = pol.arastirma(st);
            if (!u || !UNI[u].tech) return null;
            if (!yeterli(UNI[u].tech, null)) return u;
            harca(UNI[u].tech);
            st.rs = { u: u, end: st.t + Math.max(60, sum3(UNI[u].tech) * 1.0 / W.hiz) };
            askerTokenBosalt();
            st.q.push('R:' + u);
            asNot('arastirma', UNI[u].ad + ' araştırması', sureMetni(st.rs.end - st.t));
            return true;
        };
        /** Bina: ayr = dokunulmayacak hammadde */
        var binaDene = function (ayr) {
            if (st.bq.key) return false;
            if (!bekleyenBina) bekleyenBina = pol.bina(st, false);
            var k = bekleyenBina;
            if (!k) return false;
            var hedefLv = st.lv[k] + 1;
            var sure = insaatSuresi(W, st, k);
            var c = bCost(k, hedefLv);
            var dp = bPop(k, hedefLv) - bPop(k, st.lv[k]);
            if (hedefLv > BLD[k].max || sure === null || !binaGerekTamam(st, k) ||
                Math.max(c[0], c[1], c[2]) > depo() || popKullanilan(st) + dp > farmCap(st.lv.farm)) {
                var um = BLD[k].ad + ' ' + hedefLv + ' yapılamadı (gereksinim / depo / çiftlik)';
                var su = st.uyari[st.uyari.length - 1];
                if (!su || su.metin !== um) st.uyari.push({ t: st.t, metin: um });
                if (pol.binaAtlandi) pol.binaAtlandi(st, k);
                bekleyenBina = null;
                return true;
            }
            var ayrGecerli = ayr;
            // ayrilan + bina depoya sigmiyorsa ayirma yok sayilir (kilitlenmesin)
            for (var x = 0; x < 3; x++) if (ayr[x] + c[x] > depo()) { ayrGecerli = null; break; }
            if (!yeterli(c, ayrGecerli)) return false;
            harca(c);
            st.popB += dp;
            st.puan += bPts(k, hedefLv) - bPts(k, hedefLv - 1);
            st.bq = { key: k, end: st.t + sure };
            askerTokenBosalt();
            st.q.push(k); sonBinaTok = st.q.length - 1;
            asNot('bina', BLD[k].ad + ' ' + hedefLv, sureMetni(sure));
            if (pol.binaBasladi) pol.binaBasladi(st, k);
            bekleyenBina = null;
            return true;
        };
        /** Asker: bastiysa true; istenip yetmiyorsa en kucuk dilimin maliyeti; yoksa null */
        var askerDene = function (rez) {
            var bastı = false, bekler = null;
            for (var bi = 0; bi < RECRUIT_B.length; bi++) {
                var b = RECRUIT_B[bi];
                if (st.lv[b] < 1) continue;
                var bas = Math.max(st.t, st.rq[b]);
                if (bas - st.t >= H) continue;
                var sec = pol.asker(st, b);
                if (!sec) continue;
                var ud = UNI[sec.u];
                var tek = egitimSuresi(W, st, sec.u);
                var bosPop = farmCap(st.lv.farm) - popKullanilan(st);
                var ufuk = Math.max(1, Math.ceil((H - (bas - st.t)) / tek) + 1);
                var n = Math.floor(Math.min(
                    (st.r[0] - rez[0]) / ud.c[0], (st.r[1] - rez[1]) / ud.c[1], (st.r[2] - rez[2]) / ud.c[2],
                    bosPop / ud.p, ufuk, sec.max
                ));
                var enAz = Math.max(1, Math.min(sec.max, sec.enAz || 1, ufuk));
                if (n >= enAz) {
                    harca([ud.c[0] * n, ud.c[1] * n, ud.c[2] * n]);
                    st.ord[sec.u] += n;
                    st.rq[b] = bas + n * tek;
                    st.bekleyen.push({ end: st.rq[b], u: sec.u, n: n });
                    bekleyenAsker[sec.u] = (bekleyenAsker[sec.u] || 0) + n;
                    if (kayit) {
                        var son = st.adim[st.adim.length - 1];
                        if (son && son.tur === 'asker' && son.u === sec.u && st.t - son.t < 6 * 3600) { son.n += n; son.metin = son.n + ' ' + ud.ad + ' (toplam ' + st.ord[sec.u] + ')'; }
                        else st.adim.push({ t: st.t, tur: 'asker', u: sec.u, n: n, metin: n + ' ' + ud.ad + ' (toplam ' + st.ord[sec.u] + ')' });
                    }
                    bastı = true;
                } else if (!bekler && bosPop >= enAz * ud.p) {
                    bekler = [ud.c[0] * enAz, ud.c[1] * enAz, ud.c[2] * enAz];
                }
            }
            return bastı ? true : bekler;
        };

        var dongu = 0;
        while (st.t < Tson && dongu < 200000) {
            dongu++;
            var ilerleme = true, tur = 0;
            while (ilerleme && tur < 50) {
                ilerleme = false; tur++;
                if (temizlikDene()) ilerleme = true;
                var ar = arastirmaDene();
                if (ar === true) { ilerleme = true; ar = null; }
                var oncelik = pol.askerOncelik ? pol.askerOncelik(st) : false;
                var askerBekler = null;
                if (oncelik) {
                    var ra = askerDene([0, 0, 0]);
                    if (ra === true) ilerleme = true; else askerBekler = ra;
                }
                // bina: arastirmaya ve oncelikli askere ayrilan hammaddeye dokunmaz
                var ayr = [0, 0, 0];
                if (ar && Math.max(UNI[ar].tech[0], UNI[ar].tech[1], UNI[ar].tech[2]) <= depo()) for (var x = 0; x < 3; x++) ayr[x] += UNI[ar].tech[x];
                if (askerBekler) for (var y = 0; y < 3; y++) ayr[y] += askerBekler[y];
                if (binaDene(ayr)) ilerleme = true;
                if (!oncelik) {
                    var rez = rezerv();
                    var rc = pol.rezervCarpan ? pol.rezervCarpan(st) : 1;
                    if (ar) for (var z = 0; z < 3; z++) rez[z] += UNI[ar].tech[z] / Math.max(rc, 1e-9);
                    if (askerDene([rez[0] * rc, rez[1] * rc, rez[2] * rc]) === true) ilerleme = true;
                }
            }
            if (pol.bitti && pol.bitti(st)) break;
            // siradaki olay
            var dt = tick;
            if (st.bq.key) dt = Math.min(dt, st.bq.end - st.t);
            if (st.rs.u) dt = Math.min(dt, st.rs.end - st.t);
            if (!st.bq.key && bekleyenBina) {
                var c2 = bCost(bekleyenBina, st.lv[bekleyenBina] + 1);
                var bek = 0;
                for (var j = 0; j < 3; j++) if (st.r[j] < c2[j]) bek = Math.max(bek, (c2[j] - st.r[j]) / Math.max(1e-9, rate[j]) * 3600);
                if (bek > 0) dt = Math.min(dt, bek + 1);
            }
            for (var bi2 = 0; bi2 < RECRUIT_B.length; bi2++) {
                var rb = st.rq[RECRUIT_B[bi2]];
                if (rb > st.t && rb - st.t > H) dt = Math.min(dt, rb - st.t - H + 1);
            }
            dt = Math.min(dt, Tson - st.t);
            if (st.t < Tolc) dt = Math.min(dt, Tolc - st.t);
            ilerle(Math.max(1, dt));
        }
        askerTokenBosalt();
        if (!st.doneT) { st.doneT = {}; UKEYS.forEach(function (u) { st.doneT[u] = st.done[u]; }); st.puanT = st.puan; st.akademiT = st.lv.academy; st.surT = st.lv.wall; }
        if (kayit) { st.gun.push(gunOzeti(st, st.t)); }
        return st;
    }

    function gunOzeti(st, t) {
        var d = {};
        UKEYS.forEach(function (u) { if (st.done[u]) d[u] = st.done[u]; });
        var lv = {};
        BKEYS.forEach(function (k) { lv[k] = st.lv[k]; });
        return { t: t, puan: st.puan, asker: d, lv: lv, ham: st.r.map(Math.round) };
    }

    // ------------------------------------------------------------------ hedef
    /** Hedef birlik dagilimi: { birim: sayi } */
    function hedefDagilim(H, W) {
        if (H.birlik && Object.keys(H.birlik).some(function (u) { return H.birlik[u] > 0; })) {
            var o = {};
            Object.keys(H.birlik).forEach(function (u) { if (UNI[u] && H.birlik[u] > 0 && (W.okcu || !UNI[u].okcu)) o[u] = +H.birlik[u]; });
            return o;
        }
        var tz = TARZ[H.tarz] || TARZ.saldiri;
        var d = {};
        Object.keys(tz.birlik).forEach(function (u) { d[u] = tz.birlik[u]; });
        if (W.okcu) {
            Object.keys(tz.okcuEk || {}).forEach(function (u) { d[u] = tz.okcuEk[u]; });
            Object.keys(tz.okcuAz || {}).forEach(function (u) { d[u] = tz.okcuAz[u]; });
        }
        return d;
    }

    /** Bir birimi acmak icin gereken (bina, seviye) zinciri; ilk eksik bina anahtari */
    function ilkEksik(st, k, l, derin) {
        if ((derin || 0) > 10) return null;
        if (st.lv[k] >= l) return null;
        var r = BLD[k].req;
        for (var x in r) {
            var e = ilkEksik(st, x, r[x], (derin || 0) + 1);
            if (e) return e;
        }
        return k;
    }
    function birimIcinEksik(st, u) {
        var r = UNI[u].req;
        for (var x in r) {
            var e = ilkEksik(st, x, r[x]);
            if (e) return e;
        }
        return null;
    }

    // ------------------------------------------------------------------ uretici politika
    function ureticiPolitika(W, H, P, Tson) {
        var hedef = hedefDagilim(H, W);
        // kilit acma sirasi: ordudaki maliyet payi buyuk olan once
        var birimler = Object.keys(hedef).sort(function (a, b) { return sum3(UNI[b].c) * hedef[b] - sum3(UNI[a].c) * hedef[a]; });
        var azami = H.mod !== 'hedef';
        var surHedef = H.sur != null ? H.sur : ((TARZ[H.tarz] || {}).sur || 0);
        var akademi = !!H.akademi;
        var Ts = P.Ts * Tson;
        // Hammadde talebi (ordunun maliyet orani): ekonomi bu orana gore buyur
        var talep = [1, 1, 1];
        (function () {
            var t3 = [0, 0, 0];
            birimler.forEach(function (u) { for (var k = 0; k < 3; k++) t3[k] += UNI[u].c[k] * hedef[u]; });
            var s = sum3(t3) || 1;
            var bina = [1.05, 1.0, 0.85];
            for (var k = 0; k < 3; k++) talep[k] = 0.55 * bina[k] + 0.45 * 3 * (t3[k] / s);
        })();
        var oran = function (st, u, sayi) { return (sayi != null ? sayi : st.ord[u]) / hedef[u]; };
        var enAzOran = function (st, sadeceHazir) {
            var m = Infinity;
            birimler.forEach(function (u) {
                if (sadeceHazir && !birimHazir(st, u)) return;
                m = Math.min(m, oran(st, u));
            });
            return m === Infinity ? 0 : m;
        };
        var askerEvresi = function (st) { return st.t >= Ts; };
        /** Kilit acma evresi: hedef birliklerin binalari eksik mi? */
        var eksikGerek = function (st) {
            for (var i = 0; i < birimler.length; i++) {
                var e = birimIcinEksik(st, birimler[i]);
                if (e) return e;
            }
            if (akademi && st.lv.academy < 1) return ilkEksik(st, 'academy', 1);
            return null;
        };

        // Ekonomide en iyi maden: (uretim artisi x talep) / maliyet
        // Ekonomide siradaki maden: talebine gore uretimi en dusuk kalan hammadde
        var enIyiMaden = function (st) {
            var best = null, bs = Infinity;
            ['wood', 'clay', 'iron'].forEach(function (k, idx) {
                if (st.lv[k] >= 30) return;
                var s = prod(st.lv[k]) / talep[idx];
                if (s < bs - 1e-9) { bs = s; best = k; }
            });
            return best;
        };
        var depoGerekli = function (st, k) {
            if (!k || st.lv.ware >= 30) return false;
            var c = bCost(k, st.lv[k] + 1);
            var cap = wareCap(st.lv.ware);
            if (Math.max(c[0], c[1], c[2]) > cap * 0.95) return true;
            // depo birkac saatlik uretimi alabilmeli (bekleme sirasinda tasmasin)
            var r = Math.max(prod(st.lv.wood), prod(st.lv.clay), prod(st.lv.iron)) * W.resMul;
            return cap < r * (P.depoSaat || 3);
        };
        var ciftlikGerekli = function (st, k) {
            if (st.lv.farm >= 30) return false;
            var cap = farmCap(st.lv.farm);
            var kul = popKullanilan(st);
            var dp = k ? bPop(k, st.lv[k] + 1) - bPop(k, st.lv[k]) : 0;
            var esik = askerEvresi(st) ? 0.85 : 0.9;
            return kul + dp > cap * esik;
        };
        var sar = function (st, k) {
            // secilen binadan once depo / ciftlik gerekiyorsa onlar
            if (!k) return null;
            if (k !== 'farm' && k !== 'ware' && ciftlikGerekli(st, k)) k = 'farm';
            if (k !== 'ware' && depoGerekli(st, k)) return 'ware';
            return k;
        };

        var ilkAsker = P.S0 || 0;              // temizlik icin erken mizrakci
        var hqOran = P.hqK || 0.8;

        return {
            hedef: hedef,
            askerOncelik: function (st) { return !askerEvresi(st) && ilkAsker > 0 && st.ord.spear < ilkAsker; },
            rezervCarpan: function (st) {
                if (askerEvresi(st)) return P.rho != null ? P.rho : 1;
                // ekonomi evresi: temizlik mizrakcisi madenden once (geri donusu hizli)
                return (ilkAsker > 0 && st.ord.spear < ilkAsker) ? 0 : 1;
            },
            bina: function (st) {
                // asker basilacakken nufus dolduysa once ciftlik
                var askerIstiyor = askerEvresi(st) || (ilkAsker > 0 && st.lv.barracks >= 1 && st.ord.spear < ilkAsker);
                if (askerIstiyor && st.lv.farm < 30) {
                    var fc = farmCap(st.lv.farm);
                    if (fc - popKullanilan(st) < Math.max(30, fc * 0.1)) return sar(st, 'farm');
                }
                // erken temizlik mizrakcisi icin kisla
                if (ilkAsker > 0 && st.lv.barracks < 1 && (st.lv.wood + st.lv.clay + st.lv.iron) >= 6) {
                    var e0 = ilkEksik(st, 'barracks', 1);
                    if (e0) return sar(st, e0);
                }
                if (!askerEvresi(st)) {
                    var ort = (st.lv.wood + st.lv.clay + st.lv.iron) / 3;
                    var hqHedef = Math.min(20, Math.max(1, Math.floor(ort * hqOran)));
                    if (st.lv.hq < hqHedef) return sar(st, 'hq');
                    return sar(st, enIyiMaden(st));
                }
                // --- kilit acma: birimlerin / akademinin gereksinimleri (sirayla) ---
                var e = eksikGerek(st);
                if (e) return sar(st, e);
                // --- ordu evresi ---
                // 3) ciftlik (ordu buyudukce)
                if (ciftlikGerekli(st, null)) return sar(st, 'farm');
                // 4) sur: ilerlemeyle birlikte
                var ilerl = azami ? Math.min(1, (st.t - Ts) / Math.max(1, Tson - Ts)) : Math.min(1, enAzOran(st));
                if (surHedef > 0 && st.lv.wall < Math.min(surHedef, Math.ceil(surHedef * Math.min(1, ilerl * 1.3 + 0.1)))) return sar(st, 'wall');
                // 5) darbogaz: kuyrugu dolu ve hammadde biriken egitim binasi
                var cap = wareCap(st.lv.ware);
                var bir = Math.max(st.r[0], st.r[1], st.r[2]) > cap * 0.6;
                var Hs = Math.max(900, 7200 / W.hiz);
                for (var j = 0; j < RECRUIT_B.length; j++) {
                    var b = RECRUIT_B[j];
                    var kullan = birimler.some(function (u) { return UNI[u].b === b; });
                    if (!kullan || st.lv[b] < 1 || st.lv[b] >= BLD[b].max) continue;
                    if (st.rq[b] - st.t >= Hs * 0.9 && bir) return sar(st, b);
                }
                // 6) ordu evresinde de kendini kalan sure icinde odeyen maden yukseltmesi
                if (P.roi > 0) {
                    var mk = enIyiMaden(st);
                    if (mk) {
                        var mc = bCost(mk, st.lv[mk] + 1);
                        var md = (prod(st.lv[mk] + 1) - prod(st.lv[mk])) * W.resMul;
                        var geri = sum3(mc) / Math.max(1e-9, 3 * md) * 3600;
                        if (geri * P.roi < (Tson - st.t)) return sar(st, mk);
                    }
                }
                // 7) hammadde tasiyorsa ekonomi / depo
                if (Math.max(st.r[0], st.r[1], st.r[2]) > cap * 0.9) {
                    if (st.lv.ware < 30) return sar(st, 'ware');
                    return sar(st, enIyiMaden(st));
                }
                return null;
            },
            arastirma: function (st) {
                for (var i = 0; i < birimler.length; i++) {
                    var u = birimler[i];
                    if (!st.tech[u] && UNI[u].tech && birimGerekLeriTamam(st, u)) return u;
                }
                return null;
            },
            kilit: function (st) {
                if (!W.temizlik) return false;
                var n = st.scav;
                if (n >= 4) return false;
                // birlik tasima kapasitesine gore ac
                var kap = 0;
                UKEYS.forEach(function (u) { kap += st.ord[u] * UNI[u].carry; });
                var esik = [0, 1500, 8000, 40000][n];
                return kap >= esik || (n === 0 && st.lv.wood + st.lv.clay + st.lv.iron >= 3);
            },
            asker: function (st, b) {
                var evre = askerEvresi(st);
                if (!evre) {
                    // ekonomi evresinde yalniz temizlik mizrakcisi
                    if (b !== 'barracks' || ilkAsker <= 0 || st.ord.spear >= ilkAsker) return null;
                    return { u: 'spear', max: ilkAsker - st.ord.spear, enAz: Math.min(10, ilkAsker - st.ord.spear) };
                }
                var adaylar = birimler.filter(function (u) { return UNI[u].b === b && birimHazir(st, u) && (azami || st.ord[u] < hedef[u]); });
                if (!adaylar.length) return null;
                var minO = enAzOran(st, true);
                var best = null, bo = Infinity;
                adaylar.forEach(function (u) { var o = oran(st, u); if (o < bo) { bo = o; best = u; } });
                if (bo > minO + 0.03) return null;     // dengeyi bozma: geride kalan birim beklensin
                var max = azami ? 1e9 : hedef[best] - st.ord[best];
                // denge: bir seferde en cok %3'luk dilim
                max = Math.min(max, Math.max(5, Math.ceil(hedef[best] * 0.03)));
                return { u: best, max: max, enAz: Math.min(max, 5) };
            },
            bitti: function (st) {
                if (azami) return false;
                return birimler.every(function (u) { return st.done[u] >= hedef[u]; });
            }
        };
    }

    // ------------------------------------------------------------------ plan kodu politikasi (verilen plani izler)
    function kodPolitikasi(W, kod) {
        var q = (kod.queue || []).map(String);
        var batch = Math.max(1, parseInt(kod.batch, 10) || 10);
        var i = 0;
        var hedef = {};
        var arastir = [];
        var kilitIstek = 0;
        var atlanan = {};
        var islenmemis = function (st) {
            // bina olmayan isaretleri isle, ilk bina isaretinde dur
            while (i < q.length) {
                var s = q[i].trim();
                if (BLD[s]) return s;
                if (s === 'U') kilitIstek = Math.min(4, kilitIstek + 1);
                else if (s === 'S') hedef.spear = (hedef.spear || 0) + batch;
                else if (/^R:/.test(s)) { var ru = s.slice(2); if (UNI[ru]) arastir.push(ru); }
                else {
                    var m = /^([a-z]+):(\d+)$/.exec(s);
                    if (m && UNI[m[1]]) hedef[m[1]] = (hedef[m[1]] || 0) + (+m[2]);
                }
                i++;
            }
            return null;
        };
        return {
            hedef: hedef,
            bina: function (st) { return islenmemis(st); },
            binaBasladi: function (st, k) { i++; islenmemis(st); },
            binaAtlandi: function (st, k) { i++; islenmemis(st); },
            arastirma: function (st) {
                islenmemis(st);
                for (var j = 0; j < arastir.length; j++) {
                    var u = arastir[j];
                    if (!st.tech[u] && birimGerekLeriTamam(st, u)) return u;
                }
                return null;
            },
            kilit: function (st) { islenmemis(st); return st.scav < kilitIstek; },
            asker: function (st, b) {
                islenmemis(st);
                var best = null, bo = Infinity;
                Object.keys(hedef).forEach(function (u) {
                    if (UNI[u].b !== b || !birimHazir(st, u) || st.ord[u] >= hedef[u]) return;
                    var o = st.ord[u] / hedef[u];
                    if (o < bo) { bo = o; best = u; }
                });
                if (!best) return null;
                var kalan = hedef[best] - st.ord[best];
                return { u: best, max: kalan, enAz: Math.min(kalan, batch) };
            },
            bitti: function (st) {
                return i >= q.length && Object.keys(hedef).every(function (u) { return st.done[u] >= hedef[u]; }) && !st.bq.key;
            }
        };
    }

    // ------------------------------------------------------------------ disa acik
    /**
     * Ordu degeri (0..): her birimin hedefe orani, birimin maliyet payiyla agirliklandirilir.
     * Bir birim ortalamanin iki katindan fazla one gecerse fazlasi sayilmaz (dagilim korunsun);
     * az sayidaki yan birim (casus, sahmerdan) geride kaldi diye her sey sifirlanmaz.
     */
    function orduDegeri(done, hedef) {
        var birimler = Object.keys(hedef);
        if (!birimler.length) return 0;
        var ag = {}, top = 0;
        birimler.forEach(function (u) { ag[u] = sum3(UNI[u].c) * hedef[u]; top += ag[u]; });
        var ort = 0;
        birimler.forEach(function (u) { ort += (ag[u] / top) * Math.min(1, done[u] / hedef[u]); });
        var tavan = Math.min(1, ort * 2 + 0.005);
        var v = 0;
        birimler.forEach(function (u) { v += (ag[u] / top) * Math.min(tavan, done[u] / hedef[u]); });
        return v;
    }
    function puanla(st, hedef, azami, Tson, h) {
        var v = orduDegeri(st.doneT, hedef);
        // istenen akademi / duvar sure sonunda yoksa ceza (ordu degeri 0..1 araliginda)
        var ceza = 0;
        if (h && h.akademi && !(st.akademiT >= 1)) ceza += 1;
        if (h && h.sur > 0) ceza += 0.5 * Math.max(0, h.sur - (st.surT || 0)) / h.sur;
        if (azami) return v + (st.puanT || 0) * 1e-7 - ceza;
        var hepsi = Object.keys(hedef).every(function (u) { return st.done[u] >= hedef[u]; });
        if (hepsi && st.t <= Tson + 1) return 2 - st.t / Tson - ceza;   // hedefe sure icinde: ne kadar erken o kadar iyi
        if (hepsi) return 1 + 0.5 * Math.max(0, 1 - (st.t - Tson) / Tson) - ceza; // sure sonrasi ama ulasti
        return v - ceza;
    }

    /**
     * Plan uretme isi: arayuz donmasin diye parca parca ilerletilir.
     * w: dunya ayarlari {hiz, hamCarpan, temizlik, okcu}
     * h: hedef {tarz, gun, mod: 'azami'|'hedef', birlik:{}, sur, akademi}
     * Kullanim: var is = uretIs(w, h); while (!is.ilerle(5)); var r = is.sonuc();
     */
    function uretIs(w, h) {
        var W = dunya(w);
        var Tson = Math.max(1, +h.gun || 10) * 86400;
        var azami = h.mod !== 'hedef';
        var simSon = azami ? Tson : Tson * 2;
        var grid = [];
        var tsList = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
        var s0List = W.temizlik ? [0, 60, 200] : [0];
        var hqList = [0.6, 1.0];
        var rhoList = [0.2, 0.7];
        var roiList = [0, 2.5];
        tsList.forEach(function (ts) { s0List.forEach(function (s0) { hqList.forEach(function (hk) { rhoList.forEach(function (rho) { roiList.forEach(function (roi) {
            grid.push({ Ts: ts, S0: s0, hqK: hk, rho: rho, roi: roi });
        }); }); }); }); });
        var INCE = 4;
        var i = 0, best = null, ince = null;
        var dene = function (P) {
            var pol = ureticiPolitika(W, h, P, Tson);
            var st = simule(W, pol, simSon, false, Tson);
            var sc = puanla(st, pol.hedef, azami, Tson, h);
            if (!best || sc > best.sc) best = { sc: sc, P: P };
        };
        return {
            toplam: grid.length + INCE,
            yapilan: function () { return i; },
            /** n deneme yapar; bitince true */
            ilerle: function (n) {
                for (var k = 0; k < n; k++) {
                    if (i < grid.length) { dene(grid[i]); i++; continue; }
                    if (!ince) {
                        // en iyinin cevresini incele
                        ince = [-0.05, -0.025, 0.025, 0.05].map(function (d) {
                            var b = best.P;
                            return { Ts: Math.max(0, Math.min(0.95, b.Ts + d)), S0: b.S0, hqK: b.hqK, rho: b.rho, roi: b.roi };
                        });
                    }
                    var j = i - grid.length;
                    if (j >= ince.length) return true;
                    dene(ince[j]); i++;
                }
                return i >= grid.length + INCE;
            },
            sonuc: function () {
                var polS = ureticiPolitika(W, h, best.P, Tson);
                var son = simule(W, polS, simSon, true, Tson);
                return sonuc(W, son, polS.hedef, Tson, { P: best.P, azami: azami, tarz: h.tarz });
            }
        };
    }
    function uret(w, h) {
        var is = uretIs(w, h);
        while (!is.ilerle(50)) { /* devam */ }
        return is.sonuc();
    }

    /** Verilen plan kodunu bu dunyada simule eder */
    function simuleKod(w, kod, gun) {
        var W = dunya(w);
        var Tson = Math.max(1, +gun || 30) * 86400;
        var pol = kodPolitikasi(W, kod);
        var st = simule(W, pol, Tson, true);
        return sonuc(W, st, pol.hedef, Tson, { azami: false, kod: true });
    }

    function sonuc(W, st, hedef, Tson, ek) {
        var birimler = Object.keys(hedef);
        var ulasma = null;
        if (birimler.length && birimler.every(function (u) { return st.done[u] >= hedef[u]; })) ulasma = st.t;
        // gunluk ozetten: hedefe ilk ulasilan gun
        var tablo = birimler.map(function (u) {
            var gunSonu = null;
            for (var i = 0; i < st.gun.length; i++) if (st.gun[i].t <= Tson + 1) gunSonu = st.gun[i];
            var sureSonu = gunSonu ? (gunSonu.asker[u] || 0) : 0;
            return { u: u, ad: UNI[u].ad, hedef: hedef[u], sureSonu: sureSonu, simSonu: st.done[u] };
        });
        return {
            dunya: W, ek: ek, Tson: Tson, simSonu: st.t, ulasma: ulasma,
            tablo: tablo, adim: st.adim, gun: st.gun, uyari: st.uyari,
            puan: st.puan, lv: st.lv, q: st.q, hedef: hedef,
            pop: popKullanilan(st), ciftlik: farmCap(st.lv.farm)
        };
    }

    /** Plan kodu nesnesi */
    function planKodu(sonucObj, ad, batch, hedefEkle) {
        var o = { antoPlan: 1, name: ad || 'Plan', batch: Math.max(1, parseInt(batch, 10) || 10), queue: sonucObj.q.slice() };
        if (hedefEkle) {
            var u = {};
            Object.keys(sonucObj.hedef).forEach(function (k) {
                var n = sonucObj.ek.azami ? Math.max(sonucObj.hedef[k], 0) : sonucObj.hedef[k];
                if (n > 0) u[k] = Math.round(n);
            });
            if (Object.keys(u).length) o.goal = { units: u, every: 30 };
        }
        return o;
    }

    return {
        BLD: BLD, UNI: UNI, TARZ: TARZ, UKEYS: UKEYS, BKEYS: BKEYS,
        uret: uret, uretIs: uretIs, simuleKod: simuleKod, uretim: function (l, w) { return Math.round(prod(l) * dunya(w).resMul); }, planKodu: planKodu, sureMetni: sureMetni,
        hedefDagilim: function (h, w) { return hedefDagilim(h, dunya(w)); },
        _scav: scavSaatlik,
        _dene: function (w, h, P, kayit) {
            var W = dunya(w); var T = Math.max(1, +h.gun || 10) * 86400;
            var pol = ureticiPolitika(W, h, P, T);
            var st = simule(W, pol, h.mod === 'hedef' ? T * 2 : T, !!kayit, T);
            return { st: st, sc: puanla(st, pol.hedef, h.mod !== 'hedef', T, h), deger: orduDegeri(st.doneT, pol.hedef) };
        }
    };
})();
export default AntoMotor;
