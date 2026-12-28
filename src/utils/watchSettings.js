// src/utils/watchSettings.js
// Bölge takibi ve otomatik savaş raporu: varsayılanlar, eksik denetimi ve bota
// giden biçim (bot: twcu_takip.py, area_watch / war_reports).

import { parseCoord } from './twApi';

export const MAX_AREAS = 5;
export const MAX_WARS = 3;

export const newArea = () => ({
    id: Date.now(), coord: '', radius: 20, minutes: 60,
    newBarb: true, turnedBarb: true, turnedMin: 500, conquests: false, pointDrop: false, dropMin: 100,
});

export const newWar = () => ({ id: Date.now(), a: '', b: '', daily: true, hourly: false });

/** [en az, en çok, varsayılan] */
export const LIMITS = { radius: [1, 50, 20], minutes: [5, 240, 60], turnedMin: [0, 13000, 500], dropMin: [1, 13000, 100] };

/** Sayıyı izin verilen aralığa çeker; boş ya da bozuksa varsayılanı verir. */
export const clampField = (field, value) => {
    const [min, max, fallback] = LIMITS[field];
    const n = parseInt(value, 10);
    return Number.isNaN(n) ? fallback : Math.min(max, Math.max(min, n));
};

/** "MAYHEM, INTER" -> ["MAYHEM", "INTER"] */
export const splitNames = (text) => [...new Set((text || '').split(',').map((n) => n.trim()).filter(Boolean))];

const areaReady = (a) => parseCoord(a.coord) && (a.newBarb || a.turnedBarb || a.conquests || a.pointDrop);
const warReady = (w) => splitNames(w.a).length && splitNames(w.b).length && (w.daily || w.hourly);

/** Kaydı durduran eksik kart: 'area' | 'war' | null */
export const findIncomplete = ({ areaWatch = [], warReports = [] }) => {
    if (!areaWatch.every(areaReady)) return 'area';
    return warReports.every(warReady) ? null : 'war';
};

export const watchPayload = ({ areaWatch = [], warReports = [] }) => ({
    area_watch: areaWatch.map(({ id, coord, ...a }) => ({
        ...a,
        ...parseCoord(coord),
        ...Object.fromEntries(Object.keys(LIMITS).map((field) => [field, clampField(field, a[field])])),
    })),
    war_reports: warReports.map(({ id, a, b, ...w }) => ({ ...w, a: splitNames(a).join(', '), b: splitNames(b).join(', ') })),
});
