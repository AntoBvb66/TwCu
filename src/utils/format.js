// src/utils/format.js
// Sayı ve tarihleri panel diline göre yazar.

/** Panel dil kodları (oyun pazarının kodu) → Intl yerel ayarı */
const INTL_LOCALES = { cz: 'cs', dk: 'da', gr: 'el', br: 'pt-BR', se: 'sv', si: 'sl', ch: 'de-CH', ua: 'uk', ar: 'ar-u-nu-latn' };

export const intlLocale = (lang) => {
    const code = (lang || 'tr').split('-')[0];
    return INTL_LOCALES[code] || code;
};

/** Dile göre biçimleyiciler: number(1234), signed(5) → "+5", time(ts), day(ts), tick(ts) — ts saniye. */
export const createFormat = (lang, timeZone) => {
    const locale = intlLocale(lang);
    const number = new Intl.NumberFormat(locale);
    const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
    const date = (options) => {
        const formatter = new Intl.DateTimeFormat(locale, { timeZone, ...options });
        return (ts) => formatter.format(ts * 1000);
    };
    // Arapçada: artı işareti sayının solunda kalsın; grafik soldan sağa çizildiği için eksen yazısında yön imi olmasın
    const plus = locale.startsWith('ar') ? '\u200e+' : '+';
    const tick = (options) => {
        const write = date(options);
        return (ts) => write(ts).replace(/[\u200e\u200f\u061c]/g, '');
    };
    return {
        number: (n) => number.format(n),
        signed: (n) => (n > 0 ? plus : '') + number.format(n),
        compact: (n) => compact.format(n),
        time: date({ dateStyle: 'short', timeStyle: 'short' }),
        day: date({ dateStyle: 'short' }),
        tickDay: tick({ day: '2-digit', month: '2-digit' }),
        tickHour: tick({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
    };
};
