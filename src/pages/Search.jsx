import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import storage from '../utils/storage';
import {
    cleanString, cleanWorldUrl, extractWorldId, fetchArchive, fetchWorldData, findAllyByTag, findPlayerByName, formatDataTime, parseCoord,
} from '../utils/twApi';
import { createFormat } from '../utils/format';
import { splitNames } from '../utils/watchSettings';
import LineChart, { valueAt } from '../components/LineChart';
import { EntityCard, VillageHistory, WarChart } from '../components/ArchiveCards';
import './Search.css';

// Oyuncu / klan arama, gelişim, savaş karşılaştırması ve köyün geçmişi.
// Liste oyunun dosyasından (Cloudflare), geçmiş botun arşivinden gelir (fetchArchive).

const DAY = 86400;
const MAX_SELECTED = 4;
const ROWS = 50;
const COLORS = ['#0284c7', '#d97706', '#8b5cf6', '#059669'];    // koyu zeminde renk körlüğü denetiminden geçti
const METRICS = [['points', 2], ['villages', 1], ['att', 3], ['def', 4], ['sup', 5]];     // [sözcük, kayıttaki sütun]

/** Oyun dosyasının satırları → { klan: [...], oyuncu: [...] }, puana göre sıralı. */
const readEntities = (ally, player) => {
    const tags = Object.fromEntries(ally.map((r) => [r[0], r[2]]));
    const ranked = (rows) => rows.sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, rank: i + 1 }));
    return {
        klan: ranked(ally.map((r) => ({
            key: `k${r[0]}`, type: 'klan', name: r[2], full: r[1], members: +r[3], villages: +r[4], points: +r[6],
        }))),
        oyuncu: ranked(player.map((r) => ({
            key: `o${r[0]}`, type: 'oyuncu', name: r[1], tribe: tags[r[2]] || '', villages: +r[3], points: +r[4],
        }))),
    };
};

const Notice = ({ children }) => (children ? <p className="hs-notice" role="status">{children}</p> : null);

// ---------------------------------------------------------------------------
// OYUNCULAR VE KLANLAR
// ---------------------------------------------------------------------------

const Picker = ({ entities, selected, onToggle, number }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const [type, setType] = useState('klan');
    const [query, setQuery] = useState('');

    const rows = useMemo(() => {
        const needle = cleanString(query);
        return needle ? entities[type].filter((r) => [r.name, r.full, r.tribe].some((v) => cleanString(v).includes(needle))) : entities[type];
    }, [entities, type, query]);

    return (
        <div className="hs-box hs-picker">
            <div className="hs-switch">
                {[['klan', 'w.tribe'], ['oyuncu', 'w.player']].map(([key, word]) => (
                    <button key={key} type="button" aria-pressed={type === key} onClick={() => setType(key)}>{t(word)}</button>
                ))}
            </div>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('filter')} aria-label={t('filter')} />
            <ul className="hs-list">
                {rows.slice(0, ROWS).map((r) => {
                    const color = COLORS[selected.find((s) => s.item.key === r.key)?.slot];
                    return (
                        <li key={r.key}>
                            <button type="button" aria-pressed={!!color} onClick={() => onToggle(r)}
                                disabled={!color && selected.length >= MAX_SELECTED} style={color && { borderInlineStartColor: color }}>
                                <span className="hs-list-rank">{r.rank}</span>
                                <span className="hs-list-name">
                                    <bdi>{r.name}</bdi>
                                    <small><bdi>{type === 'klan' ? r.full : r.tribe || t('w.noTribe')}</bdi></small>
                                </span>
                                <span className="hs-list-points">
                                    {number(r.points)}
                                    <small>{t('w.villages')}: {number(r.villages)}</small>
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <p className="hs-note">{t('hint')}</p>
        </div>
    );
};

/** Seçilenlerin gelişimi: tek ölçü, tek eksen; altında aynı sayıların tablosu. */
const Growth = ({ chosen, format, first, last }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const [metric, setMetric] = useState('points');
    const [days, setDays] = useState(7);

    const from = days ? Math.max(first, last - days * DAY) : first;
    const column = METRICS.find(([word]) => word === metric)[1];
    const series = useMemo(() => chosen.map(({ item, card, slot }) => ({
        key: item.key, name: item.name, color: COLORS[slot], points: card.seri.map((r) => [r[0], r[column]]),
    })), [chosen, column]);

    // Tablo: kısa dönemde saat saat, uzun dönemde gün gün; en yeni üstte
    const step = last - from <= DAY ? 3600 : DAY;
    const moments = [];
    for (let ts = last; ts >= from && moments.length < 60; ts -= step) moments.push(ts);

    if (last <= first) return <Notice>{t('w.nohist', { t: format.time(first) })}</Notice>;
    return (
        <section className="hs-box">
            <div className="hs-filters">
                <h2>{t('w.kgrowth')}</h2>
                <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('w.kgrowth')}>
                    {[[1, '24h'], [7, '7d'], [30, '30d']].map(([n, text]) => <option key={n} value={n}>{text}</option>)}
                    <option value={0}>{t('w.since', { t: format.day(first) })}</option>
                </select>
                <select value={metric} onChange={(e) => setMetric(e.target.value)} aria-label={t('w.points')}>
                    {METRICS.map(([word]) => <option key={word} value={word}>{t(`w.${word}`)}</option>)}
                </select>
            </div>
            <LineChart series={series} from={from} to={last} format={format} label={`${t('w.kgrowth')} · ${t(`w.${metric}`)}`} />
            <details>
                <summary>{t('table')}</summary>
                <div className="hs-scroll">
                    <table className="hs-table">
                        <thead><tr><th>{t(`w.${metric}`)}</th>{series.map((s) => <th key={s.key}><bdi>{s.name}</bdi></th>)}</tr></thead>
                        <tbody>
                            {moments.map((ts) => (
                                <tr key={ts}>
                                    <th scope="row">{format.time(ts)}</th>
                                    {series.map((s) => {
                                        const value = valueAt(s.points, ts);
                                        return <td key={s.key} className="hs-num">{value === null ? '–' : format.number(value)}</td>;
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
};

const CardsTab = ({ world, entities, lang }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const [selected, setSelected] = useState([]);       // [{ item, slot }] — renk seçilene bağlıdır, sırasına değil
    const [cards, setCards] = useState({});             // key -> kart
    const [archive, setArchive] = useState(null);       // { kayitli, ilk, son, dilim }
    const [failed, setFailed] = useState(false);

    const format = useMemo(() => createFormat(lang, archive?.dilim), [lang, archive?.dilim]);

    const toggle = (item) => {
        if (selected.some((s) => s.item.key === item.key)) {
            setSelected(selected.filter((s) => s.item.key !== item.key));
            return;
        }
        const slot = COLORS.findIndex((_, i) => !selected.some((s) => s.slot === i));
        setSelected([...selected, { item, slot }]);
        if (!cards[item.key]) load(item.key);
    };

    const load = async (key) => {
        setFailed(false);
        try {
            const { kartlar = [], yok, ...meta } = await fetchArchive(world.id, `kartlar?id=${key}`);
            setArchive(meta);
            if (kartlar[0]) setCards((prev) => ({ ...prev, [key]: kartlar[0] }));
        } catch {
            setFailed(true);
        }
    };

    const chosen = selected.map((s) => ({ ...s, card: cards[s.item.key] }));
    const recorded = chosen.filter((s) => s.card);
    return (
        <div className="hs-grid">
            <Picker entities={entities} selected={selected} onToggle={toggle} number={format.number} />
            <div className="hs-results">
                {selected.length > 0 && (
                    <div className="hs-chips">
                        {selected.map(({ item, slot }) => (
                            <button key={item.key} type="button" onClick={() => toggle(item)}>
                                <i style={{ background: COLORS[slot] }} /><bdi>{item.name}</bdi> ✕
                            </button>
                        ))}
                    </div>
                )}
                <Notice>{failed ? t('unreachable') : archive && !archive.kayitli && t('notArchived')}</Notice>
                {recorded.length > 0 && <Growth chosen={recorded} format={format} first={archive.ilk} last={archive.son} />}
                <div className="hs-cards">
                    {chosen.map(({ item, card, slot }) => <EntityCard key={item.key} item={item} card={card} color={COLORS[slot]} format={format} />)}
                </div>
                {archive?.kayitli && (
                    <p className="hs-note">
                        {t('w.data', { t: format.time(archive.son) })} · {t('w.since', { t: format.time(archive.ilk) })} · {t('w.servert')}: {archive.dilim}
                    </p>
                )}
            </div>
        </div>
    );
};

// ---------------------------------------------------------------------------
// SAVAŞ
// ---------------------------------------------------------------------------

const WarTab = ({ world, lang }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const { t: tWar } = useTranslation('translation', { keyPrefix: 'notificationSettings.war' });
    const [sides, setSides] = useState(() => storage.get('hs_war', { a: '', b: '' }));
    const [seconds, setSeconds] = useState(DAY);
    const [state, setState] = useState({});             // { result, names, error, loading }

    useEffect(() => { storage.set('hs_war', sides); }, [sides]);

    /** "MAYHEM, INTER" → { ids: ['k1', 'k2'], names: 'MAYHEM, INTER', missing: [] } */
    const resolve = (text) => {
        const found = splitNames(text).map((name) => {
            const tribe = findAllyByTag(world.ally, name);
            const player = !tribe && findPlayerByName(world.player, name);
            return tribe ? { id: `k${tribe.id}`, name: tribe.tag } : player ? { id: `o${player.id}`, name: player.name } : { name };
        });
        return { ids: found.filter((f) => f.id).map((f) => f.id), names: found.map((f) => f.name).join(', '), missing: found.filter((f) => !f.id).map((f) => f.name) };
    };

    const compare = async (event, sn = seconds) => {
        event?.preventDefault();
        const [a, b] = [resolve(sides.a), resolve(sides.b)];
        const missing = [...a.missing, ...b.missing];
        if (missing.length) return setState({ error: tWar('notFound', { names: missing.join(', ') }) });
        if (!a.ids.length || !b.ids.length) return undefined;
        if (new Set([...a.ids, ...b.ids].map((id) => id[0])).size > 1) return setState({ error: t('w.samekind') });
        setState((prev) => ({ ...prev, error: '', loading: true }));
        try {
            const result = await fetchArchive(world.id, `savas?a=${a.ids.join(',')}&b=${b.ids.join(',')}&sn=${sn}`);
            return setState(result.kayitli ? { result, a: a.names, b: b.names } : { error: t('notArchived') });
        } catch {
            return setState({ error: t('unreachable') });
        }
    };

    const changePeriod = (value) => {
        setSeconds(value);
        if (state.result) compare(null, value);
    };

    return (
        <>
            <form className="hs-box hs-form" onSubmit={compare}>
                {[['a', 'sideA'], ['b', 'sideB']].map(([side, word]) => (
                    <label key={side} className={`hs-side-${side}`}>
                        <span>{tWar(word)}</span>
                        <input type="text" value={sides[side]} placeholder={side === 'a' ? 'ABC, DEF' : 'XYZ'}
                            onChange={(e) => setSides((prev) => ({ ...prev, [side]: e.target.value }))} />
                    </label>
                ))}
                <select value={seconds} onChange={(e) => changePeriod(Number(e.target.value))} aria-label={t('w.kwar')}>
                    {[[3600, '1h'], [DAY, '24h'], [7 * DAY, '7d']].map(([n, text]) => <option key={n} value={n}>{text}</option>)}
                    <option value={0}>{t('w.alltime')}</option>
                </select>
                <button type="submit" className="hs-primary" disabled={state.loading}>{t('compare')}</button>
            </form>
            <Notice>{state.error}</Notice>
            {state.result && (
                <div className="hs-box" style={{ opacity: state.loading ? 0.5 : 1 }}>
                    <WarChart result={state.result} nameA={state.a} nameB={state.b} format={createFormat(lang, state.result.dilim)} />
                </div>
            )}
        </>
    );
};

// ---------------------------------------------------------------------------
// KÖYÜN GEÇMİŞİ
// ---------------------------------------------------------------------------

const VillageTab = ({ world, lang }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'search' });
    const { t: tg } = useTranslation();
    const [text, setText] = useState('');
    const [state, setState] = useState({});             // { result, error, loading }

    const show = async (event) => {
        event.preventDefault();
        const coord = parseCoord(text);
        if (!coord) return;
        setState((prev) => ({ ...prev, error: '', loading: true }));
        try {
            const result = await fetchArchive(world.id, `koy/${coord.x}/${coord.y}`);
            setState(!result.kayitli ? { error: t('notArchived') } : result.koy ? { result } : { error: t('w.novillage', { w: world.id.toUpperCase() }) });
        } catch {
            setState({ error: t('unreachable') });
        }
    };

    return (
        <>
            <form className="hs-box hs-form" onSubmit={show}>
                <label>
                    <span>{tg('notificationSettings.area.coord')}</span>
                    <input type="text" dir="ltr" placeholder="500|500" value={text} onChange={(e) => setText(e.target.value)} />
                </label>
                <button type="submit" className="hs-primary" disabled={state.loading}>{tg('notificationSettings.common.show')}</button>
            </form>
            <Notice>{state.error}</Notice>
            {state.result && <VillageHistory result={state.result} format={createFormat(lang, state.result.dilim)} />}
        </>
    );
};

// ---------------------------------------------------------------------------

const Search = () => {
    const { t, i18n } = useTranslation('translation', { keyPrefix: 'search' });
    const { t: tg } = useTranslation();
    const [worldUrl, setWorldUrl] = useState(() => storage.get('hs_world_url', storage.get('mg_world_url', 'https://ptc1.tribalwars.com.pt/')));
    const [world, setWorld] = useState(null);           // { id, ally, player, dataAt }
    const [tab, setTab] = useState('cards');
    const [status, setStatus] = useState('');

    useEffect(() => { storage.set('hs_world_url', worldUrl); }, [worldUrl]);

    const entities = useMemo(() => world && readEntities(world.ally, world.player), [world]);

    const load = async (event) => {
        event.preventDefault();
        const url = cleanWorldUrl(worldUrl);
        const id = extractWorldId(url);
        if (!id) return setStatus(tg('common.invalidWorldUrl'));
        setStatus(tg('mapGenerator.status.fetching'));
        try {
            const { ally, player, dataAt } = await fetchWorldData(url);
            setWorld({ id, ally, player, dataAt });
            return setStatus(`${id.toUpperCase()} · ${t('w.data', { t: formatDataTime(dataAt) })}`);
        } catch {
            return setStatus(tg('common.worldEmpty'));
        }
    };

    const tabs = [['cards', t('tabCards')], ['war', t('w.kwar')], ['village', t('w.khistory')]];
    return (
        <div className="hs-page">
            <h1>{t('title')}</h1>
            <form className="hs-box hs-form" onSubmit={load}>
                <label>
                    <span>{tg('mapGenerator.worldUrl')}</span>
                    <input type="url" dir="ltr" value={worldUrl} onChange={(e) => setWorldUrl(e.target.value)} />
                </label>
                <button type="submit" className="hs-primary">{tg('mapGenerator.fetchBtn')}</button>
                {status && <p className="hs-note" role="status">{status}</p>}
            </form>
            {world && (
                <>
                    <div className="hs-switch hs-tabs">
                        {tabs.map(([key, name]) => (
                            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{name}</button>
                        ))}
                    </div>
                    {/* Sekmeler gizlenir, kaldırılmaz: geri dönünce sonuç yerinde durur. Dünya değişince sıfırlanır. */}
                    <div key={world.id}>
                        <div hidden={tab !== 'cards'}><CardsTab world={world} entities={entities} lang={i18n.language} /></div>
                        <div hidden={tab !== 'war'}><WarTab world={world} lang={i18n.language} /></div>
                        <div hidden={tab !== 'village'}><VillageTab world={world} lang={i18n.language} /></div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Search;
