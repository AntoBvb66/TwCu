// src/utils/isinMap.js
// Işın takibinin olayları ve haritası: ilk harita + sırayla işlenen olaylar = istenen andaki harita.

export const continent = (x, y) => Math.floor(y / 100) * 10 + Math.floor(x / 100);

/** Cevaptaki diziler → olay nesneleri. from / to: kıtalar, dist: alan. */
export const readEvents = ({ alan, olaylar }) => olaylar.map((row) => {
    const o = Object.fromEntries(alan.map((key, i) => [key, row[i]]));
    o.from = o.x1 === null ? null : continent(o.x1, o.y1);
    o.to = o.x2 === null ? null : continent(o.x2, o.y2);
    o.dist = o.from === null || o.to === null ? null : Math.hypot(o.x1 - o.x2, o.y1 - o.y2);
    return o;
});

/** Yeni gelen olaylar eskilerin arkasına; sonradan geçersiz sayılanlar düşer. */
export const mergeEvents = (old, answer) => {
    const invalid = new Set(answer.gecersiz);
    const last = old.length ? old[old.length - 1].no : 0;
    return [...old.filter((o) => !invalid.has(o.no)), ...readEvents(answer).filter((o) => o.no > last)];
};

/** ts anındaki harita: Map(köy → [x, y, sahip]). Kayıttan önceki fetihler (gecmis) ilk haritada zaten vardır. */
export const mapAt = (base, events, ts) => {
    const villages = new Map(base.map(([id, x, y, owner]) => [id, [x, y, owner]]));
    for (const o of events) {
        if (o.gecmis || o.an2 > ts) continue;
        if (o.x2 === null) villages.delete(o.koy);
        else villages.set(o.koy, [o.x2, o.y2, o.s1]);
    }
    return villages;
};

/** Oyuncu köyü en çok olan klanlar: [[etiket, köy], ...] */
export const topTribes = (villages, tribeOf, count) => {
    const sums = new Map();
    for (const [, , owner] of villages.values()) {
        const tribe = owner && tribeOf(owner);
        if (tribe) sums.set(tribe, (sums.get(tribe) || 0) + 1);
    }
    return [...sums].sort((a, b) => b[1] - a[1]).slice(0, count);
};
