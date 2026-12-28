import React from 'react';
import { useTranslation } from 'react-i18next';

// Arama sayfasının kartları. Veri botun arşivinden gelir (twcu_api.py); /anto komutlarının
// Telegram'da gösterdiği sayılarla aynıdır.

const METRICS = [['puan', 'points'], ['koy', 'villages'], ['att', 'att'], ['sav', 'def'], ['des', 'sup']];
const CONQUERS = [['diger', 'wother'], ['klansiz', 'wnone'], ['barbar', 'wbarb'], ['ic', 'wint'], ['geri', 'wback']];
const DAY = 86400;

const withTribe = (name, tribe, t) => (name ? `${name}${tribe ? ` (${tribe})` : ''}` : t('w.wbarb'));

/** Fetih satırları: { ts, yeni, yeni_klan, eski, eski_klan, puan } (+ koy, yer, tur) */
const ConquestTable = ({ rows, format }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    return (
        <div className="hs-scroll">
            <table className="hs-table hs-conquests">
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={`${r.ts}-${i}`} className={r.tur ? `hs-${r.tur}` : undefined}>
                            <td className="hs-when">{format.time(r.ts)}</td>
                            <td>
                                {r.koy && <span className="hs-village"><bdi>{r.koy}</bdi> {r.yer}</span>}
                                <bdi>{withTribe(r.yeni, r.yeni_klan, t)}</bdi> ← <bdi className="hs-muted">{withTribe(r.eski, r.eski_klan, t)}</bdi>
                            </td>
                            <td className="hs-num">{format.number(r.puan)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
};

/** Oyuncu / klan kartı. card yoksa (geçmişi tutulmayan dünya) yalnız oyun dosyasındaki bilgiler yazılır. */
export const EntityCard = ({ item, card, color, format }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const period = (key) => {
        const growth = card.artis[key];
        return growth && !growth.tam ? `${format.day(growth.bas)} →` : key;
    };
    const facts = item.type === 'klan'
        ? [[t('w.members'), format.number(item.members)], card && [t('w.domin'), `${format.number(card.hakimiyet)}%`]]
        : [[t('w.tribe'), item.tribe || t('w.noTribe')]];

    let growing = '';
    if (card && item.type === 'oyuncu') {
        const days = Math.floor((card.an - (card.buyudu || card.kayit)) / DAY);
        growing = days ? t('w.nogrow', { n: days }) : card.buyudu ? format.time(card.buyudu) : '';
        if (growing && card.yalniz_savunma) growing += ` · ${t('w.onlydef')}`;
    }
    const former = card ? [...card.adlar].reverse().slice(0, 6) : [];
    const tribes = (card?.klanlar || []).map((k) => k || '—').slice(-8);

    return (
        <article className="hs-card" style={{ borderTopColor: color }}>
            <header className="hs-card-head">
                <div>
                    <h3><bdi>{item.name}</bdi></h3>
                    {item.full && item.full !== item.name && <p><bdi>{item.full}</bdi></p>}
                </div>
                <div className="hs-card-points">
                    <strong>{format.number(card ? card.puan : item.points)}</strong>
                    <span>{t('w.points')} · {t('w.rank')} {format.number(card ? card.sira : item.rank)}</span>
                </div>
            </header>
            <dl className="hs-facts">
                {!card && <div><dt>{t('w.villages')}</dt><dd>{format.number(item.villages)}</dd></div>}
                {facts.filter(Boolean).map(([name, value]) => <div key={name}><dt>{name}</dt><dd><bdi>{value}</bdi></dd></div>)}
                {growing && <div><dt>{t('w.lastact')}</dt><dd>{growing}</dd></div>}
                {tribes.length > 1 && <div><dt>{t('w.histtribe')}</dt><dd><bdi>{tribes.join(' → ')}</bdi></dd></div>}
                {former.length > 0 && <div><dt>{t('w.oldnames')}</dt><dd><bdi>{former.join(', ')}</bdi></dd></div>}
            </dl>
            {card && (
                <>
                    <table className="hs-table">
                        <thead><tr><th>{t('w.inc')}</th><th>{t('w.now')}</th><th>{period('24h')}</th><th>{period('7d')}</th></tr></thead>
                        <tbody>
                            {METRICS.map(([field, word]) => (
                                <tr key={field}>
                                    <th scope="row">{t(`w.${word}`)}</th>
                                    <td className="hs-num">{format.number(card[field])}</td>
                                    {['24h', '7d'].map((p) => (
                                        <td key={p} className="hs-num">{card.artis[p] ? format.signed(card.artis[p][field]) : '–'}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <table className="hs-table">
                        <thead><tr><th>{t('w.conqs')}</th><th>{t('w.total')}</th><th>24h</th><th>7d</th></tr></thead>
                        <tbody>
                            {[['alim', 'wtaken'], ...CONQUERS, ['kayip', 'wlost']].map(([field, word]) => (
                                <tr key={field} className={{ alim: 'hs-gains', kayip: 'hs-losses' }[field]}>
                                    <th scope="row">{t(`w.${word}`)}</th>
                                    {['hepsi', '24h', '7d'].map((p) => <td key={p} className="hs-num">{format.number(card.fetih[p][field] || 0)}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {card.fetihler.length > 0 && (
                        <details>
                            <summary>{t('lastConquests')} ({format.number(card.fetihler.length)})</summary>
                            <ConquestTable rows={card.fetihler} format={format} />
                        </details>
                    )}
                </>
            )}
        </article>
    );
};

/** Ortadan iki yana çubuk: her satır kendi büyüğüne göre ölçülür, sayılar çubuğun ucunda yazar. */
const PairRow = ({ label, a, b, write }) => {
    const top = Math.max(Math.abs(a), Math.abs(b)) || 1;
    const bar = (value, side) => (
        <div className={`hs-pair-side hs-pair-${side}`}>
            <span className={value ? undefined : 'hs-muted'}>{write(value)}</span>
            {value > 0 && <i style={{ width: `calc((100% - var(--hs-number)) * ${Math.max(0.01, value / top)})` }} />}
        </div>
    );
    return (
        <div className="hs-pair" role="row">
            <div className="hs-pair-label" role="rowheader">{label}</div>
            <div className="hs-pair-bars">{bar(a, 'a')}{bar(b, 'b')}</div>
        </div>
    );
};

/** result: twcu_analiz.savas() sonucu. */
export const WarChart = ({ result, nameA, nameB, format }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const { a, b } = result;
    const span = (from, to) => `${format.time(from)} – ${format.time(to)}`;
    return (
        <div className="hs-war">
            <div className="hs-war-names">
                <strong className="hs-side-a"><bdi>{nameA}</bdi></strong>
                <strong className="hs-side-b"><bdi>{nameB}</bdi></strong>
            </div>
            <h3>{t('w.conqs')} <small>{result.bas ? span(result.bas, result.son) : t('w.alltime')}</small></h3>
            {[['karsi', 'wopp'], ...CONQUERS, ['alim', 'wtaken'], ['kayip', 'wlost']].map(([field, word]) => (
                <PairRow key={field} label={t(`w.${word}`)} a={a.fetih[field] || 0} b={b.fetih[field] || 0} write={format.number} />
            ))}
            {a.artis && b.artis && (
                <>
                    <h3>{t('w.inc')} <small>{span(a.artis.bas, a.artis.son)}</small></h3>
                    {[['att', 'att'], ['sav', 'def'], ['des', 'sup'], ['puan', 'points']].map(([field, word]) => (
                        <PairRow key={field} label={t(`w.${word}`)} a={a.artis[field]} b={b.artis[field]} write={format.signed} />
                    ))}
                    <p className="hs-note">{t('w.bulk')}</p>
                </>
            )}
        </div>
    );
};

/** result: { koy: { ad, yer, puan, sahip, klan }, fetihler } */
export const VillageHistory = ({ result, format }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const { koy, fetihler } = result;
    return (
        <article className="hs-card">
            <header className="hs-card-head">
                <div>
                    <h3><bdi>{koy.ad}</bdi> <span dir="ltr">({koy.yer})</span></h3>
                    <p>{t('w.owner')}: <bdi>{withTribe(koy.sahip, koy.klan, t)}</bdi></p>
                </div>
                <div className="hs-card-points"><strong>{format.number(koy.puan)}</strong><span>{t('w.points')}</span></div>
            </header>
            <h4>{t('w.conqs')} ({format.number(fetihler.length)})</h4>
            {fetihler.length > 0 && <ConquestTable rows={fetihler} format={format} />}
        </article>
    );
};
