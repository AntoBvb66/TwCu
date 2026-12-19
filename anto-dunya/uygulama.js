// Anto Dunya Planlayici - sayfa mantigi.
// Hesap, sunucu varsa sunucuda (sonuc kalici baglantiyla saklanir), yoksa bu tarayicida
// (web/isci.js) yapilir. Betige aktarma kodu sonuctan sayfada uretilir.

import AntoMotor from './motor/ordu.js';
import { kuyruktanPlan, BINA_AD } from './motor/birlestir.js';
import { db, getDefaultStartLevels } from './motor/twBuildingData.js';

const M = AntoMotor;
const $ = (id) => document.getElementById(id);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const SIRA = ['spear', 'sword', 'axe', 'archer', 'spy', 'light', 'marcher', 'heavy', 'ram', 'catapult'];
const GUNLER = [3, 5, 7, 10, 14, 21, 30, 45];
const BINA_SIRA = ['hq', 'barracks', 'stable', 'workshop', 'academy', 'smithy', 'rally', 'statue', 'market',
    'wood', 'clay', 'iron', 'farm', 'ware', 'hiding', 'wall', 'watchtower', 'church', 'first_church'];
const KISA = { hq: 'AB', farm: 'Çiftlik', ware: 'Depo', rally: 'İçtima', wood: 'Odun', clay: 'Kil', iron: 'Demir' };
const MOD_AD = { academy: 'Akademi', noble: 'İlk Soylu', full: 'Tüm Binalar', res: 'Hammadde 30/30/30', military: 'Eko + Asker', feed: 'Beslemeli Köy', custom: 'Özel Hedef' };
const MOD_ACIKLAMA = {
    academy: 'Girilen dünya hızı, üretim faktörü ve başlangıç seviyelerine göre Akademiye (ilk soylu) en kısa sürede ulaştıran inşaat sırasını hesaplar. Ocak, depo ve çiftlik yatırımlarını kendisi dengeler.',
    noble: 'Akademiye ek olarak ilk soylunun masrafı da (1 altın para + soylu birimi: toplam 68.000 odun, 80.000 kil, 75.000 demir; Depo 20 gerekir) hazır olana kadarki en kısa yolu hesaplar. Akademi bittikten sonra bu hammaddenin birikmesi gerektiği için daha fazla ocak kurar.',
    full: 'Köydeki bütün binaları (kilise ve gözetleme kulesi hariç; Akademi 1 seviye) en kısa sürede en üst seviyeye çıkaran inşaat sırasını hesaplar.',
    res: 'Odun, kil ve demir ocaklarını en kısa sürede 30. seviyeye çıkaran inşaat sırasını hesaplar. Gereken ana bina, depo ve çiftlik seviyelerini kendisi ekler.',
    military: 'Ocakları ve Çiftliği 30\'a, Kışla/Ahır\'ı en üst seviyeye çıkarırken her hammaddenin %{{share}} payı askere ayrılır. Harcanamayan asker payı (Kışla/Ahır yetişmediyse) süreye ceza olarak eklenir; plan önce ocakları, gelir büyüdükçe Kışla ve Ahırı büyütür.',
    feed: 'Hammaddenin başka köylerden geldiğini varsayar (besleme ayarı; boşsa sınırsız) ve tüm binaları en kısa sürede bitirir. Ana Bina, Depo ve Çiftlik öne alınır, ocaklar sona kalır.',
    custom: 'Aşağıya girilen hedef seviyelere en kısa sürede ulaştıran sırayı hesaplar. Ön koşullar (ör. Ahır için Kışla 5, Demirci 5, Ana Bina 10) kendiliğinden eklenir.'
};
const DUGME = { kuyruk: '⚡ En hızlı kuyruğu hesapla', ordu: '⚔️ Ordu planını hesapla', dene: '🧪 Bu dünyada dene' };
const ANAHTAR = 'antoPlanlayici.form.v1';

// Hesap sunucusu: ayar.js ANTO_API tanimlarsa (ornek: sayfa GitHub Pages'teyse VDS adresi) oraya gider,
// tanimlamazsa sayfanin kendi sunucusuna (api/...). Tuneldeki ngrok uyari sayfasi basliktan atlanir.
const API_TABAN = String(window.ANTO_API || '');
const API_DIS = /^https?:\/\//i.test(API_TABAN);
function apiIstek(yol, secenek) {
    const s = Object.assign({ cache: 'no-store' }, secenek || {});
    if (API_DIS) s.headers = Object.assign({ 'ngrok-skip-browser-warning': 'true' }, s.headers || {});
    return fetch(API_TABAN + yol, s);
}

const durum = {
    is: 'kuyruk', mod: 'academy', tarz: 'saldiri', ordMod: 'azami', oto: {},
    sunucu: false, calisiyor: false, hazir: [],
    tur: null, girdi: null, sonuc: null, id: null
};

// ------------------------------------------------------------------ yardimcilar
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.z); toast.z = setTimeout(() => t.classList.remove('on'), 2400); }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function sayi(n) { return Math.round(n).toLocaleString('tr-TR'); }
function sure(sn) { return M.sureMetni(sn); }
function gunMetni(sn) { const g = sn / 86400; return g < 10 ? g.toFixed(1).replace('.', ',') + ' gün' : Math.round(g) + ' gün'; }
function kpiHtml(b, s, k) { return '<div class="kpi"><b>' + b + '</b><span>' + s + '</span><small>' + (k || '') + '</small></div>'; }
function num(id, vars) { const v = parseFloat($(id).value); return isFinite(v) ? v : vars; }
function kopyala(metin, mesaj) {
    const ok = () => toast(mesaj || 'Kopyalandı.');
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(metin).then(ok, () => eskiKopya(metin, ok)); return; }
    eskiKopya(metin, ok);
}
function eskiKopya(metin, ok) {
    const t = document.createElement('textarea'); t.value = metin; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); ok(); } catch (e) { toast('Kopyalanamadı, elle seç.'); }
    t.remove();
}
function dosyaAdi(s, uz) { return String(s).replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_') + uz; }
function indir(ad, metin, tip) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([metin], { type: tip || 'application/json' }));
    a.download = ad; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// ------------------------------------------------------------------ dunya
function dunyaAyar() {
    return { hiz: num('hiz', 1) || 1, hamCarpan: num('ham', 1) || 1, temizlik: $('temizlik').checked, okcu: $('okcu').checked };
}
function kontrolYaz() {
    const w = dunyaAyar();
    $('kontrol').textContent = '10. seviye maden ≈ ' + sayi(M.uretim(10, w)) + '/saat, 20. seviye ≈ ' + sayi(M.uretim(20, w)) + '/saat';
}

// ------------------------------------------------------------------ sekmeler
function sekmeSec(is) {
    durum.is = is;
    $$('#isSekme button').forEach((b) => b.classList.toggle('on', b.dataset.is === is));
    $('panelKuyruk').classList.toggle('gizli', is !== 'kuyruk');
    $('panelOrdu').classList.toggle('gizli', is !== 'ordu');
    $('panelDene').classList.toggle('gizli', is !== 'dene');
    if (!durum.calisiyor) $('hesapla').textContent = DUGME[is];
}

// ------------------------------------------------------------------ bina kuyrugu girdileri
function seviyeIzgarasi(kap, onEk, degerler, bosBirak) {
    $(kap).innerHTML = BINA_SIRA.map((k) => {
        const v = degerler[k] || 0;
        return '<div class="izgara"><label for="' + onEk + k + '">' + esc(BINA_AD[k]) + '</label>' +
            '<input type="number" id="' + onEk + k + '" data-k="' + k + '" min="0" max="' + db[k].max + '" value="' + (bosBirak && !v ? '' : v) + '"' +
            (bosBirak ? ' placeholder="–"' : '') + '></div>';
    }).join('');
}
function seviyeOku(kap) {
    const o = {};
    $$('#' + kap + ' input').forEach((i) => { const n = parseInt(i.value, 10); o[i.dataset.k] = isFinite(n) ? Math.max(0, Math.min(db[i.dataset.k].max, n)) : 0; });
    return o;
}
function baslangicOzetYaz() {
    const lv = seviyeOku('baslangicIzgara');
    const yeni = getDefaultStartLevels();
    const farkli = BINA_SIRA.filter((k) => (lv[k] || 0) !== (yeni[k] || 0));
    $('baslangicOzet').textContent = farkli.length ? '· ' + farkli.map((k) => (KISA[k] || BINA_AD[k]) + ' ' + lv[k]).join(', ') : '· yeni köy';
}
function modUygula(m) {
    const eski = durum.mod;
    if (eski === 'military' && 'askerPay' in durum.oto) { $('askerPay').value = durum.oto.askerPay; delete durum.oto.askerPay; }
    if (eski === 'feed' && 'sinirsiz' in durum.oto) { $('sinirsiz').checked = durum.oto.sinirsiz; delete durum.oto.sinirsiz; }
    if (m === 'military' && !(num('askerPay', 0) > 0) && eski !== m) { durum.oto.askerPay = $('askerPay').value; $('askerPay').value = 30; }
    if (m === 'feed' && eski !== m && !$('sinirsiz').checked && !(num('besleme', 0) > 0)) { durum.oto.sinirsiz = false; $('sinirsiz').checked = true; }
    durum.mod = m;
    $$('#modlar .hedef').forEach((b) => b.classList.toggle('on', b.dataset.mod === m));
    $('ozelKart').classList.toggle('gizli', m !== 'custom');
    ekonomiYaz();
}
function ekonomiYaz() {
    const pay = num('askerPay', 0);
    $('profil').disabled = !(pay > 0);
    $('profilSatir').style.opacity = pay > 0 ? 1 : 0.55;
    $('besleme').disabled = $('sinirsiz').checked;
    $('modAciklama').textContent = MOD_ACIKLAMA[durum.mod].replace('{{share}}', pay > 0 ? pay : 30);
}

// ------------------------------------------------------------------ ordu girdileri
function birlikTablosu(degerler) {
    const w = dunyaAyar();
    $('birlikTablo').innerHTML = SIRA.filter((u) => !(M.UNI[u].okcu && !w.okcu)).map((u) => {
        const v = degerler && degerler[u] ? degerler[u] : 0;
        return '<tr><td>' + esc(M.UNI[u].ad) + '</td><td><input type="number" min="0" step="10" data-u="' + u + '" value="' + v + '"></td></tr>';
    }).join('');
}
function birlikOku() {
    const o = {};
    $$('#birlikTablo input').forEach((i) => { const n = Math.max(0, parseInt(i.value, 10) || 0); if (n) o[i.dataset.u] = n; });
    return o;
}
function tarzIsaretle(t) { durum.tarz = t; $$('#tarzlar .cip').forEach((b) => b.classList.toggle('on', b.dataset.tarz === t)); }
function tarzUygula(t) {
    tarzIsaretle(t);
    if (t !== 'ozel') { birlikTablosu(M.hedefDagilim({ tarz: t }, dunyaAyar())); $('sur').value = M.TARZ[t].sur; }
}
function ordModUygula(m) {
    durum.ordMod = m;
    $$('#ordMod button').forEach((b) => b.classList.toggle('on', b.dataset.mod === m));
    $('ordModIpucu').innerHTML = m === 'azami'
        ? 'Verilen sürede bu <b>oranda</b> olabildiğince büyük ordu kurar. Sayılar tam bir köyün ordusudur; oran olarak kullanılır.'
        : 'Aşağıdaki birliklere <b>en kısa sürede</b> ulaşmayı hedefler ve süre içinde yetişip yetişmediğini söyler.';
    $('birlikBaslik').textContent = m === 'azami' ? 'Ordu dağılımı (oran)' : 'Hedef birlikler';
}
function gunCipleri() {
    $('gunler').innerHTML = GUNLER.map((g) => '<button class="cip' + (num('gun', 0) === g ? ' on' : '') + '" data-gun="' + g + '">' + g + ' gün</button>').join('');
}

// ------------------------------------------------------------------ hazir planlar
async function hazirYukle() {
    const dene = async (url) => { const r = url.startsWith('api/') ? await apiIstek(url) : await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); };
    try { durum.hazir = durum.sunucu ? await dene('api/hazir') : await dene('hazir.json'); }
    catch (e) { try { durum.hazir = await dene('hazir.json'); } catch (e2) { durum.hazir = []; } }
    $('hazirSec').innerHTML = durum.hazir.length
        ? durum.hazir.map((h, i) => '<option value="' + i + '">' + esc(h.ad) + '</option>').join('')
        : '<option value="">(hazır plan bulunamadı: kodu aşağıya yapıştır)</option>';
    hazirNot(false);
}
function hazirNot(dunyaYaz) {
    const s = durum.hazir[+$('hazirSec').value];
    $('hazirNot').textContent = s ? s.not + (s.hiz ? ' Hız ' + s.hiz + ' / hammadde ' + (s.ham || 1) + ' dünyası için hazırlandı.' : '') : '';
    if (dunyaYaz && s && s.hiz) { $('hiz').value = s.hiz; $('ham').value = s.ham || 1; kontrolYaz(); }
}

// ------------------------------------------------------------------ girdileri topla
function girdiTopla() {
    const w = dunyaAyar();
    if (durum.is === 'kuyruk') {
        const g = {
            mod: durum.mod, detayli: $('detayli').checked,
            baslangic: seviyeOku('baslangicIzgara'),
            ozelHedef: durum.mod === 'custom' ? seviyeOku('ozelIzgara') : undefined,
            ayar: {
                dunyaHizi: w.hiz, hammaddeHizi: w.hamCarpan,
                besleme: num('besleme', 0), sinirsiz: $('sinirsiz').checked,
                askerPay: num('askerPay', 0), profil: $('profil').value,
                ucretsizBitirme: $('ucretsiz').checked, binaOdulu: $('odul').checked
            },
            temizlik: w.temizlik, ad: MOD_AD[durum.mod] + ' hız' + w.hiz + (w.hamCarpan !== 1 ? ' x' + w.hamCarpan : ''),
            parti: 10, hedefEkle: false
        };
        if (g.mod === 'custom' && !BINA_SIRA.some((k) => g.ozelHedef[k] > (g.baslangic[k] || 0))) throw new Error('Özel hedefte en az bir binanın seviyesi başlangıçtan yüksek olmalı.');
        return ['kuyruk', g];
    }
    if (durum.is === 'ordu') {
        const birlik = birlikOku();
        if (!Object.keys(birlik).length) throw new Error('En az bir birlik hedefi gir.');
        const gun = Math.max(1, Math.min(120, Math.round(num('gun', 10))));
        const tarzAd = { saldiri: 'Saldırı', savunma: 'Savunma', karisik: 'Karışık', ozel: 'Özel' }[durum.tarz];
        return ['ordu', {
            dunya: w,
            hedef: { tarz: durum.tarz === 'ozel' ? 'saldiri' : durum.tarz, gun, mod: durum.ordMod, birlik, sur: Math.round(num('sur', 0)), akademi: $('akademi').checked },
            ad: tarzAd + ' ' + gun + 'g hız' + w.hiz + (w.hamCarpan !== 1 ? ' x' + w.hamCarpan : ''), parti: 10, hedefEkle: false
        }];
    }
    let kod = null;
    const metin = $('denenecekKod').value.trim();
    if (metin) { try { kod = JSON.parse(metin); } catch (e) { throw new Error('Plan kodu okunamadı (JSON değil).'); } }
    else { const s = durum.hazir[+$('hazirSec').value]; kod = s && s.kod; }
    if (!kod || !Array.isArray(kod.queue)) throw new Error('Plan kodu okunamadı.');
    return ['dene', { dunya: w, kod, gun: Math.round(num('denemeGun', 60)) }];
}

// ------------------------------------------------------------------ hesap
function ilerlemeYaz(m) {
    const yuzde = m.toplam ? Math.max(2, Math.min(100, Math.round(100 * m.ilerleme / m.toplam))) : null;
    $('ilerleme').querySelector('i').style.width = (yuzde === null ? 100 : yuzde) + '%';
    let y = 'Hesaplanıyor…';
    if (m.durum === 'sirada') y = 'Sırada bekliyor' + (m.sira ? ' (' + m.sira + '. sıra)' : '') + '…';
    else if (m.asama === 'polish') y = 'Kuyruk iyileştiriliyor… tur ' + m.ilerleme;
    else if (yuzde !== null) y = (durum.is === 'kuyruk' ? 'Kuyruk aranıyor… %' : 'Hesaplanıyor… %') + yuzde;
    $('ilerlemeYazi').textContent = y;
}
function hesapBasla() {
    durum.calisiyor = true;
    $('hesapla').disabled = true; $('hesapla').textContent = 'Hesaplanıyor…';
    $('ilerleme').style.display = 'block'; ilerlemeYaz({ ilerleme: 0, toplam: 100 });
}
function hesapBitti() {
    durum.calisiyor = false;
    $('hesapla').disabled = false; $('hesapla').textContent = DUGME[durum.is];
    $('ilerleme').style.display = 'none';
}
async function hesapla() {
    if (durum.calisiyor) return;
    let tur, girdi;
    try { [tur, girdi] = girdiTopla(); } catch (e) { toast(e.message); return; }
    formuKaydet();
    hesapBasla();
    try {
        if (durum.sunucu) await sunucudaHesapla(tur, girdi);
        else await yereldeHesapla(tur, girdi);
    } catch (e) {
        hataGoster(e.message || String(e));
    } finally { hesapBitti(); }
}
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
async function sunucudaHesapla(tur, girdi) {
    const r = await apiIstek('api/is', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tur, girdi, iletisim: $('iletisim').value }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.hata || ('Sunucu hatası (' + r.status + ')'));
    history.replaceState(null, '', '#sonuc=' + j.id);
    await sonucBekle(j.id);
}
async function sonucBekle(id) {
    for (;;) {
        const r = await apiIstek('api/is/' + encodeURIComponent(id));
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.hata || 'Sonuç bulunamadı.');
        if (j.durum === 'bitti') { sonucGoster(j.tur, j.girdi, j.sonuc, id); return; }
        if (j.durum === 'hata') throw new Error(j.hata || 'Hesap başarısız oldu.');
        ilerlemeYaz(j);
        await bekle(900);
    }
}
function yereldeHesapla(tur, girdi) {
    return new Promise((coz, red) => {
        let isci;
        try { isci = new Worker(new URL('./isci.js', import.meta.url), { type: 'module' }); }
        catch (e) { red(new Error('Tarayıcı yerel hesabı desteklemiyor: ' + e.message)); return; }
        let g = null;
        isci.onmessage = (e) => {
            const m = e.data;
            if (m.tip === 'girdi') g = m.girdi;
            else if (m.tip === 'ilerleme') ilerlemeYaz(m);
            else if (m.tip === 'sonuc') { isci.terminate(); history.replaceState(null, '', location.pathname + location.search); sonucGoster(tur, g, m.sonuc, null); coz(); }
            else if (m.tip === 'hata') { isci.terminate(); red(new Error(m.hata)); }
        };
        isci.onerror = (e) => { isci.terminate(); red(new Error('Yerel hesap başlatılamadı: ' + (e.message || 'bilinmeyen hata') + '. Sayfayı sunucu üzerinden açın (BASLAT.bat).')); };
        isci.postMessage({ tur, girdi });
    });
}
function hataGoster(m) {
    $('sonuc').innerHTML = '<div class="hata">❌ ' + esc(m) + '</div>';
    $('disaKart').classList.add('gizli');
}

// ------------------------------------------------------------------ sonuc
function sonucGoster(tur, girdi, sonuc, id) {
    durum.tur = tur; durum.girdi = girdi; durum.sonuc = sonuc; durum.id = id;
    if (id) {
        $('baglanti').classList.remove('gizli');
        $('baglantiYazi').value = location.origin + location.pathname + '#sonuc=' + id;
    } else $('baglanti').classList.add('gizli');
    if (tur === 'kuyruk') kuyrukGoster(girdi, sonuc);
    else orduGoster(girdi, sonuc, tur);
    // disa aktarma
    $('disaKart').classList.remove('gizli');
    $('disTemizlikSatir').classList.toggle('gizli', tur !== 'kuyruk');
    $('amKart').classList.toggle('gizli', tur !== 'kuyruk');
    if (tur === 'kuyruk') {
        $('planAd').value = girdi.ad; $('parti').value = girdi.parti || 10;
        $('disTemizlik').checked = !!girdi.temizlik;
        $('hedefEkle').checked = false; $('hedefEkle').disabled = !girdi.ayar.troops;
    } else if (tur === 'ordu') {
        $('planAd').value = girdi.ad; $('parti').value = girdi.parti || 10;
        $('hedefEkle').checked = false; $('hedefEkle').disabled = false;
    } else {
        const k = sonuc.kod;
        $('planAd').value = k.name || 'Plan'; $('parti').value = k.batch || 10;
        $('hedefEkle').checked = !!k.goal; $('hedefEkle').disabled = !k.goal;
    }
    kodYaz();
    if (window.innerWidth < 960) $('sonucKart').scrollIntoView({ behavior: 'smooth' });
}

function ayarMetni(g) {
    const a = g.ayar;
    const p = ['Hedef: ' + MOD_AD[g.mod], 'hız ' + a.worldSpeed, 'hammadde ' + a.mineSpeed];
    if (a.feedUnlimited) p.push('besleme sınırsız'); else if (a.feed) p.push('besleme ' + sayi(a.feed.w) + '/saat');
    if (a.troops) p.push('asker %' + a.troops.share + ' ' + (a.troops.profile === 'def' ? 'savunma' : 'saldırı'));
    p.push('3 dk ' + (a.freeFinish ? 'açık' : 'kapalı'), 'ödül ' + (a.buildingRewards ? 'açık' : 'kapalı'));
    if (g.detayli) p.push('detaylı arama');
    return p.join(' · ');
}

function gunGunSatirlar(g, satirlar) {
    const lv = { ...g.startLevels };
    const out = [];
    let gun = 1;
    satirlar.forEach((s, i) => {
        while (s.bitis > gun * 86400 && i > 0) { out.push({ gun, lv: { ...lv }, puan: satirlar[i - 1].puan, ordu: satirlar[i - 1].ordu }); gun++; }
        if (!s.uyari) lv[s.bina] = s.seviye;
    });
    const son = satirlar[satirlar.length - 1];
    if (son) out.push({ gun: null, t: son.bitis, lv: { ...lv }, puan: son.puan, ordu: son.ordu });
    return out;
}

function kuyrukGoster(g, s) {
    const p = s.plan, o = s.optimizer, oz = p.ozet;
    let kpi = kpiHtml('Hedefe ulaşma', gunMetni(o.sure), o.birikim > 0 ? 'inşaat ' + gunMetni(o.insaat) + ' + birikim ' + gunMetni(o.birikim) : 'son bina ' + sure(oz.sure));
    kpi += kpiHtml('Puan', sayi(oz.puan), 'kuyruk sonunda');
    kpi += kpiHtml('Bina adımı', sayi(s.kuyruk.length), p.girisAdim ? '+' + p.girisAdim + ' başlangıç adımı' : 'her adım 1 seviye');
    const ordu = Object.keys(oz.ordu);
    if (ordu.length) {
        const top = ordu.reduce((t, u) => t + oz.ordu[u], 0);
        kpi += kpiHtml('Ordu', sayi(top) + ' birlik', ordu.map((u) => esc(M.UNI[u].ad) + ' ' + sayi(oz.ordu[u])).join(', '));
    }
    if (oz.uyari) kpi += kpiHtml('Uyarı', '<span class="kotu">' + oz.uyari + '</span>', 'satır inşa edilemedi');

    const lv = oz.seviye;
    const binalar = BINA_SIRA.filter((k) => lv[k] > 0).map((k) => esc(BINA_AD[k]) + ' ' + lv[k]).join(' · ');

    const gg = gunGunSatirlar(g, p.satirlar);
    let gunHtml = '<div class="kutu"><table class="liste"><tr><th>Gün</th><th class="sag">Puan</th><th class="sag">AB</th><th class="sag" title="Odun / Kil / Demir">Madenler</th><th class="sag">Çiftlik</th><th class="sag">Depo</th><th class="sag" title="Asker nüfusu">Ordu</th></tr>';
    gg.forEach((x) => {
        gunHtml += '<tr><td class="dar">' + (x.gun ? x.gun + '. gün' : 'Son (' + gunMetni(x.t) + ')') + '</td><td class="sag">' + sayi(x.puan) + '</td><td class="sag">' + (x.lv.hq || 0) +
            '</td><td class="sag">' + (x.lv.wood || 0) + ' / ' + (x.lv.clay || 0) + ' / ' + (x.lv.iron || 0) + '</td><td class="sag">' + (x.lv.farm || 0) + '</td><td class="sag">' + (x.lv.ware || 0) +
            '</td><td class="sag">' + (x.ordu ? sayi(x.ordu) : '—') + '</td></tr>';
    });
    gunHtml += '</table></div>';

    let tablo = '<div class="cipler" id="satirSuz" style="margin:6px 0 8px">' +
        [['hepsi', 'Hepsi'], ['ek', 'Asker / araştırma / temizlik olanlar'], ['uyari', 'Uyarılar']].map((x, i) => '<button class="cip' + (i === 0 ? ' on' : '') + '" data-suz="' + x[0] + '">' + x[1] + '</button>').join('') +
        '</div><div class="kutu"><table class="liste" id="satirTablo"><tr><th class="sag">#</th><th>Başlar</th><th>Bina</th><th class="sag">Bekleme</th><th class="sag">Süre</th><th class="sag">Puan</th><th class="sag" title="Nüfus / çiftlik sınırı">Nüfus</th><th>Ek adımlar</th></tr>';
    p.satirlar.forEach((r) => {
        const ek = r.cikti.map((c) => '<span class="etiket ' + c.tur + '">' + esc(c.metin) + '</span>').join('');
        tablo += '<tr data-ek="' + (r.cikti.length ? 1 : 0) + '" data-uyari="' + (r.uyari ? 1 : 0) + '"' + (r.uyari ? ' class="uyar"' : '') + '><td class="sag">' + r.sira + '</td><td class="dar">' + sure(r.basla) +
            '</td><td class="dar">' + esc(r.ad) + ' <b>' + r.seviye + '</b></td><td class="sag dar">' + (r.bekleme === null ? '∞' : r.bekleme > 0 ? sure(r.bekleme) : '·') +
            '</td><td class="sag dar">' + sure(r.sure) + '</td><td class="sag">' + sayi(r.puan) + '</td><td class="sag dar">' + sayi(r.nufus) + '/' + sayi(r.ciftlik) +
            '</td><td>' + (r.uyari ? '<span class="uyari">⚠️ ' + esc(r.uyari) + '</span> ' : '') + ek + '</td></tr>';
    });
    tablo += '</table></div>';

    $('sonuc').innerHTML = '<div class="kpiler">' + kpi + '</div>' +
        '<p class="ipucu">' + esc(ayarMetni(g)) + '</p>' +
        '<p class="ipucu" style="margin-top:6px"><b>Binalar (kuyruk sonu):</b> ' + binalar + '</p>' +
        (g.ayar.troops ? '<p class="ipucu">Asker sayıları, gelirin %' + g.ayar.troops.share + ' payıyla kuyruk boyunca basılabilenlerdir; plana parti parti asker adımı olarak yazılır.</p>' : '') +
        '<p class="ipucu">İnşaat süreleri ve maliyetler oyunun tablosundandır. Yağma, görev ödülü ve temizlik geliri hesaba katılmadı; gerçekte biraz daha hızlı ilerler.</p>' +
        '<details open><summary>Gün gün</summary>' + gunHtml + '</details>' +
        '<details><summary>Kuyruk (' + p.satirlar.length + ' satır)</summary>' + tablo + '</details>';

    $$('#satirSuz .cip').forEach((b) => b.addEventListener('click', () => {
        $$('#satirSuz .cip').forEach((x) => x.classList.toggle('on', x === b));
        $$('#satirTablo tr[data-ek]').forEach((tr) => {
            const f = b.dataset.suz;
            tr.style.display = f === 'hepsi' || (f === 'ek' && tr.dataset.ek === '1') || (f === 'uyari' && tr.dataset.uyari === '1') ? '' : 'none';
        });
    }));
}

function orduGoster(g, s, tur) {
    const r = s.sonuc;
    const h = tur === 'ordu' ? g.hedef : null;
    const azami = r.ek.azami;
    let kpi = '';
    if (h) {
        if (azami) {
            const top = r.tablo.reduce((t, x) => t + x.sureSonu, 0);
            kpi += kpiHtml('Süre sonunda ordu', sayi(top) + ' birlik', h.gun + '. gün');
        } else if (r.ulasma !== null && r.ulasma <= r.Tson + 1) kpi += kpiHtml('Hedefe ulaşma', '<span class="iyi">' + gunMetni(r.ulasma) + '</span>', 'süre: ' + h.gun + ' gün ✓');
        else if (r.ulasma !== null) kpi += kpiHtml('Hedefe ulaşma', '<span class="kotu">' + gunMetni(r.ulasma) + '</span>', h.gun + ' güne yetişmiyor');
        else kpi += kpiHtml('Hedefe ulaşma', '<span class="kotu">yetişmiyor</span>', (h.gun * 2) + ' günde de olmuyor');
    } else kpi += kpiHtml('Plan biter', gunMetni(r.simSonu), r.simSonu >= r.Tson - 1 ? 'izleme süresi doldu' : 'bütün adımlar tamam');
    const sonGun = r.gun.length ? r.gun[Math.min(r.gun.length - 1, Math.max(0, Math.round(r.Tson / 86400) - 1))] : null;
    kpi += kpiHtml('Puan', sayi(h ? (sonGun ? sonGun.puan : r.puan) : r.puan), h ? h.gun + '. gün' : 'plan sonu');
    kpi += kpiHtml('Çiftlik', sayi(r.pop) + ' / ' + sayi(r.ciftlik), 'nüfus (hesap sonu)');
    kpi += kpiHtml('Adım', sayi(s.kod ? s.kod.queue.length : r.q.length), 'plan kodunda');

    let tablo = '<table class="liste"><tr><th>Birim</th><th class="sag">' + (h ? h.gun + '. günde' : 'Plan sonunda') + '</th><th class="sag">' + (azami ? 'Dağılım' : 'Hedef') + '</th><th>İlerleme</th></tr>';
    r.tablo.forEach((x) => {
        const n = h ? x.sureSonu : x.simSonu;
        const o = Math.min(1, n / Math.max(1, x.hedef));
        tablo += '<tr><td>' + esc(x.ad) + '</td><td class="sag"><b>' + sayi(n) + '</b></td><td class="sag">' + sayi(x.hedef) + '</td><td><div class="cubuk' + (o < 1 ? ' eksik' : '') + '"><i style="width:' + Math.round(o * 100) + '%"></i></div></td></tr>';
    });
    tablo += '</table>';
    const binalar = M.BKEYS.filter((k) => r.lv[k] > 0).map((k) => esc(M.BLD[k].ad) + ' ' + r.lv[k]).join(' · ');

    let gunHtml = '<div class="kutu"><table class="liste"><tr><th>Gün</th><th class="sag">Puan</th><th class="sag" title="Odun / Kil / Demir">Madenler</th><th class="sag">Çiftlik</th><th>Ordu</th></tr>';
    r.gun.forEach((x, i) => {
        if (i === r.gun.length - 1 && i > 0 && Math.abs(x.t - r.gun[i - 1].t) < 1) return;
        const ord = SIRA.filter((u) => x.asker[u]).map((u) => esc(M.UNI[u].ad) + ' ' + sayi(x.asker[u])).join(', ') || '—';
        gunHtml += '<tr><td class="dar">' + (Math.abs(x.t / 86400 - Math.round(x.t / 86400)) < 0.01 ? Math.round(x.t / 86400) + '. gün' : gunMetni(x.t)) + '</td><td class="sag">' + sayi(x.puan) + '</td><td class="sag">' + x.lv.wood + ' / ' + x.lv.clay + ' / ' + x.lv.iron + '</td><td class="sag">' + x.lv.farm + '</td><td>' + ord + '</td></tr>';
    });
    gunHtml += '</table></div>';

    const turAd = { bina: 'Bina', asker: 'Asker', arastirma: 'Araştırma', temizlik: 'Temizlik' };
    let adimHtml = '<div class="cipler" id="adimSuz" style="margin:6px 0 8px">' +
        ['hepsi', 'bina', 'asker', 'arastirma', 'temizlik'].map((t, i) => '<button class="cip' + (i === 0 ? ' on' : '') + '" data-tur="' + t + '">' + (turAd[t] || 'Hepsi') + '</button>').join('') +
        '</div><div class="kutu"><table class="liste" id="adimTablo"><tr><th>Zaman</th><th>Ne</th><th class="sag">Süre</th></tr>';
    r.adim.forEach((a) => {
        adimHtml += '<tr data-tur="' + a.tur + '"><td class="dar">' + sure(a.t) + '</td><td>' + (turAd[a.tur] ? '<span class="etiket ' + a.tur + '">' + turAd[a.tur] + '</span> ' : '') + esc(a.metin) + '</td><td class="sag">' + esc(a.ek || '') + '</td></tr>';
    });
    adimHtml += '</table></div>';
    const uyari = r.uyari.length ? '<p class="uyari">⚠️ ' + r.uyari.slice(0, 5).map((u) => sure(u.t) + ' ' + esc(u.metin)).join('<br>⚠️ ') + '</p>' : '';
    const aciklama = h
        ? '<p class="ipucu">Hesap tahminidir: inşaat süreleri oyunun tablosundan, asker eğitim ve araştırma süreleri ile temizlik geliri yaklaşık değerdir. Yağma, ödül ve görev hammaddesi hesaba katılmadı.</p>'
        : '<p class="ipucu">Plan bu dünya ayarlarında sırayla izlendi. Yağma, ödül ve görev hammaddesi hesaba katılmadı.</p>';

    $('sonuc').innerHTML = '<div class="kpiler">' + kpi + '</div>' + tablo +
        '<p class="ipucu" style="margin-top:8px"><b>Binalar (hesap sonu):</b> ' + binalar + '</p>' + uyari + aciklama +
        '<details open><summary>Gün gün</summary>' + gunHtml + '</details>' +
        '<details><summary>Adım adım (' + r.adim.length + ')</summary>' + adimHtml + '</details>';
    $$('#adimSuz .cip').forEach((b) => b.addEventListener('click', () => {
        $$('#adimSuz .cip').forEach((x) => x.classList.toggle('on', x === b));
        $$('#adimTablo tr[data-tur]').forEach((tr) => { tr.style.display = b.dataset.tur === 'hepsi' || tr.dataset.tur === b.dataset.tur ? '' : 'none'; });
    }));
}

// ------------------------------------------------------------------ betige aktar
function kodUret() {
    const s = durum.sonuc, g = durum.girdi;
    if (!s) return null;
    const ad = $('planAd').value.trim() || 'Plan';
    const parti = Math.max(1, Math.min(1000, parseInt($('parti').value, 10) || 10));
    const hedef = $('hedefEkle').checked && !$('hedefEkle').disabled;
    if (durum.tur === 'kuyruk') {
        const p = kuyruktanPlan({ queue: s.kuyruk, startLevels: g.startLevels, ayar: g.ayar, temizlik: $('disTemizlik').checked, ad, batch: parti, hedefEkle: hedef });
        return { kod: p.kod, am: p.amKodu, plan: p };
    }
    if (durum.tur === 'ordu') return { kod: M.planKodu(s.sonuc, ad, parti, hedef) };
    const k = JSON.parse(JSON.stringify(s.kod));
    k.antoPlan = 1; k.name = ad; k.batch = parti;
    if (!hedef) delete k.goal;
    return { kod: k };
}
function kodYaz() {
    const x = kodUret();
    $('kod').value = x ? JSON.stringify(x.kod) : '';
    $('amKod').value = x && x.am ? x.am : '';
}
function ozetMetni() {
    const x = kodUret(); const k = x.kod; const s = durum.sonuc; const g = durum.girdi;
    const L = ['ANTO DÜNYA PLANLAYICI — ' + k.name];
    if (durum.id) L.push('Sonuç bağlantısı: ' + $('baglantiYazi').value);
    if (durum.tur === 'kuyruk') {
        const p = x.plan;
        L.push(ayarMetni(g));
        L.push('Hedefe ulaşma: ' + gunMetni(s.optimizer.sure) + ' · Puan: ' + p.ozet.puan + ' · Bina adımı: ' + s.kuyruk.length);
        const ord = Object.keys(p.ozet.ordu);
        if (ord.length) L.push('Ordu: ' + ord.map((u) => M.UNI[u].ad + ' ' + p.ozet.ordu[u]).join(', '));
        L.push('', 'KUYRUK');
        p.satirlar.forEach((r) => L.push('  ' + String(r.sira).padStart(3) + '  ' + sure(r.basla).padStart(9) + '  ' + r.ad + ' ' + r.seviye +
            (r.uyari ? '  [!] ' + r.uyari : '') + (r.cikti.length ? '  + ' + r.cikti.map((c) => c.metin).join(', ') : '')));
    } else {
        const r = s.sonuc, w = g.dunya, h = durum.tur === 'ordu' ? g.hedef : null;
        L.push('Dünya hızı: ' + w.hiz + ' · Hammadde: ' + w.hamCarpan + ' · Temizlik: ' + (w.temizlik ? 'var' : 'yok') + ' · Okçu: ' + (w.okcu ? 'var' : 'yok'));
        if (h) L.push('Tarz: ' + h.tarz + ' · ' + (h.mod === 'azami' ? 'Süre içinde en güçlü ordu' : 'Hedef birliklere en kısa sürede') + ' · Süre: ' + h.gun + ' gün');
        L.push('', 'ORDU');
        r.tablo.forEach((t) => L.push('  ' + t.ad + ': ' + (h ? t.sureSonu : t.simSonu) + ' / ' + t.hedef));
        if (h && !r.ek.azami) L.push('  Hedefe ulaşma: ' + (r.ulasma !== null ? gunMetni(r.ulasma) : 'yetişmiyor'));
        L.push('', 'GÜN GÜN');
        r.gun.forEach((d) => L.push('  ' + gunMetni(d.t) + ' | puan ' + d.puan + ' | maden ' + d.lv.wood + '/' + d.lv.clay + '/' + d.lv.iron + ' | çiftlik ' + d.lv.farm + ' | ' +
            (SIRA.filter((u) => d.asker[u]).map((u) => M.UNI[u].ad + ' ' + d.asker[u]).join(', ') || '-')));
        L.push('', 'ADIMLAR');
        r.adim.forEach((a) => L.push('  ' + sure(a.t) + '  ' + a.metin + (a.ek ? '  (' + a.ek + ')' : '')));
    }
    L.push('', 'PLAN KODU (betikte Plan > Plan kodu)', JSON.stringify(k));
    if (x.am) L.push('', 'HESAP YÖNETİCİSİ ŞABLON KODU', x.am);
    return L.join('\r\n');
}

// ------------------------------------------------------------------ form kaydi
const KAYITLI = ['hiz', 'ham', 'temizlik', 'okcu', 'besleme', 'sinirsiz', 'askerPay', 'profil', 'ucretsiz', 'odul', 'detayli', 'gun', 'sur', 'akademi', 'denemeGun', 'iletisim'];
function formuKaydet() {
    try {
        const f = { is: durum.is, mod: durum.mod, tarz: durum.tarz, ordMod: durum.ordMod, baslangic: seviyeOku('baslangicIzgara'), ozel: seviyeOku('ozelIzgara'), birlik: birlikOku() };
        KAYITLI.forEach((id) => { const e = $(id); f[id] = e.type === 'checkbox' ? e.checked : e.value; });
        localStorage.setItem(ANAHTAR, JSON.stringify(f));
    } catch (e) { /* gizli mod vb. */ }
}
function formuYukle() {
    let f = null;
    try { f = JSON.parse(localStorage.getItem(ANAHTAR) || 'null'); } catch (e) { f = null; }
    return f;
}
function formaYaz(f) {
    KAYITLI.forEach((id) => { if (f[id] === undefined) return; const e = $(id); if (e.type === 'checkbox') e.checked = !!f[id]; else e.value = f[id]; });
}

// sonuc baglantisiyla acilinca girdileri forma geri yaz
function girdiFormaYaz(tur, g) {
    if (!g) return;
    if (tur === 'kuyruk') {
        const a = g.ayar;
        formaYaz({ hiz: a.worldSpeed, ham: a.mineSpeed, besleme: a.feed ? a.feed.w : 0, sinirsiz: a.feedUnlimited, askerPay: a.troops ? a.troops.share : 0, profil: a.troops ? a.troops.profile : 'off', ucretsiz: a.freeFinish, odul: a.buildingRewards, detayli: g.detayli, temizlik: g.temizlik });
        seviyeIzgarasi('baslangicIzgara', 'b_', g.startLevels, false);
        if (g.ozelHedef) seviyeIzgarasi('ozelIzgara', 'o_', g.ozelHedef, true);
        durum.oto = {}; durum.mod = g.mod;
        $$('#modlar .hedef').forEach((b) => b.classList.toggle('on', b.dataset.mod === g.mod));
        $('ozelKart').classList.toggle('gizli', g.mod !== 'custom');
        ekonomiYaz(); baslangicOzetYaz();
    } else {
        const w = g.dunya;
        formaYaz({ hiz: w.hiz, ham: w.hamCarpan, temizlik: w.temizlik, okcu: w.okcu });
        if (tur === 'ordu') {
            const h = g.hedef;
            formaYaz({ gun: h.gun, sur: h.sur, akademi: h.akademi });
            tarzIsaretle(h.tarz); birlikTablosu(h.birlik); ordModUygula(h.mod); gunCipleri();
        } else {
            $('denenecekKod').value = JSON.stringify(g.kod);
            formaYaz({ denemeGun: g.gun });
        }
    }
    kontrolYaz();
    sekmeSec(tur);
}

// ------------------------------------------------------------------ olaylar
$$('#isSekme button').forEach((b) => b.addEventListener('click', () => { sekmeSec(b.dataset.is); formuKaydet(); }));
$$('#modlar .hedef').forEach((b) => b.addEventListener('click', () => { modUygula(b.dataset.mod); formuKaydet(); }));
$('askerPay').addEventListener('input', () => { delete durum.oto.askerPay; ekonomiYaz(); });
$('sinirsiz').addEventListener('change', () => { delete durum.oto.sinirsiz; ekonomiYaz(); });
$('besleme').addEventListener('input', ekonomiYaz);
$('baslangicIzgara').addEventListener('input', baslangicOzetYaz);
$('baslangicSifirla').addEventListener('click', () => { seviyeIzgarasi('baslangicIzgara', 'b_', getDefaultStartLevels(), false); baslangicOzetYaz(); formuKaydet(); });
$('ozelTemizle').addEventListener('click', () => { seviyeIzgarasi('ozelIzgara', 'o_', {}, true); formuKaydet(); });
$$('#tarzlar .cip').forEach((b) => b.addEventListener('click', () => tarzUygula(b.dataset.tarz)));
$$('#ordMod button').forEach((b) => b.addEventListener('click', () => ordModUygula(b.dataset.mod)));
$('gunler').addEventListener('click', (e) => { const b = e.target.closest('[data-gun]'); if (!b) return; $('gun').value = b.dataset.gun; gunCipleri(); });
$('gun').addEventListener('input', gunCipleri);
$('birlikTablo').addEventListener('input', () => { if (durum.tarz !== 'ozel') tarzIsaretle('ozel'); });
['hiz', 'ham'].forEach((id) => $(id).addEventListener('input', kontrolYaz));
$('okcu').addEventListener('change', () => { const d = birlikOku(); if (durum.tarz !== 'ozel') tarzUygula(durum.tarz); else birlikTablosu(d); });
$('hazirSec').addEventListener('change', () => hazirNot(true));
$('hesapla').addEventListener('click', hesapla);
['planAd', 'parti', 'hedefEkle', 'disTemizlik'].forEach((id) => { $(id).addEventListener('input', kodYaz); $(id).addEventListener('change', kodYaz); });
$('kopyala').addEventListener('click', () => kopyala($('kod').value, 'Plan kodu kopyalandı.'));
$('amKopyala').addEventListener('click', () => kopyala($('amKod').value, 'Hesap Yöneticisi kodu kopyalandı.'));
$('baglantiKopyala').addEventListener('click', () => kopyala($('baglantiYazi').value, 'Sonuç bağlantısı kopyalandı.'));
$('indirPlan').addEventListener('click', () => { const x = kodUret(); if (x) indir(dosyaAdi(x.kod.name, '.json'), JSON.stringify(x.kod, null, 1)); });
$('indirOzet').addEventListener('click', () => { const x = kodUret(); if (x) indir(dosyaAdi(x.kod.name, '_ozet.txt'), '\ufeff' + ozetMetni(), 'text/plain;charset=utf-8'); });
document.querySelector('main section').addEventListener('change', formuKaydet);

// ------------------------------------------------------------------ baslangic
async function basla() {
    const f = formuYukle();
    seviyeIzgarasi('baslangicIzgara', 'b_', (f && f.baslangic) || getDefaultStartLevels(), false);
    seviyeIzgarasi('ozelIzgara', 'o_', (f && f.ozel) || {}, true);
    if (f) formaYaz(f);
    kontrolYaz();
    durum.mod = 'academy';
    modUygula(f && f.mod ? f.mod : 'academy');
    if (f && f.birlik && Object.keys(f.birlik).length && f.tarz === 'ozel') { tarzIsaretle('ozel'); birlikTablosu(f.birlik); }
    else tarzUygula(f && f.tarz && f.tarz !== 'ozel' ? f.tarz : 'saldiri');
    if (f && f.sur !== undefined) $('sur').value = f.sur;
    ordModUygula(f && f.ordMod ? f.ordMod : 'azami');
    gunCipleri(); baslangicOzetYaz();
    sekmeSec(f && f.is ? f.is : 'kuyruk');

    try {
        const r = await apiIstek('api/saglik');
        durum.sunucu = r.ok && (await r.json()).ok === true;
    } catch (e) { durum.sunucu = false; }
    $('hesapYeri').textContent = durum.sunucu
        ? '🖥️ Hesap sunucuda yapılır; sonuç bir bağlantıyla saklanır, sonra tekrar açabilirsin.'
        : '💻 Hesap bu tarayıcıda yapılır (sunucu bağlı değil).';
    await hazirYukle();

    const m = /#sonuc=([A-Za-z0-9_-]{6,16})/.exec(location.hash);
    if (m && durum.sunucu) {
        hesapBasla();
        try {
            const r = await apiIstek('api/is/' + m[1]);
            const j = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(j.hata || 'Sonuç bulunamadı.');
            if (j.girdi) girdiFormaYaz(j.tur, j.girdi);
            if (j.durum === 'bitti') sonucGoster(j.tur, j.girdi, j.sonuc, m[1]);
            else if (j.durum === 'hata') throw new Error(j.hata || 'Hesap başarısız oldu.');
            else await sonucBekle(m[1]);
        } catch (e) { hataGoster(e.message); } finally { hesapBitti(); }
    }
}
basla();
