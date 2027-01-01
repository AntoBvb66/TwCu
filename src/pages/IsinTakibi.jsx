import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import storage from '../utils/storage';
import { callIsin, hasSession, logout } from '../utils/isinApi';
import { isinText } from '../utils/isinText';
import { continent, mapAt, mergeEvents, readEvents, topTribes } from '../utils/isinMap';
import { cleanString } from '../utils/twApi';
import { createFormat } from '../utils/format';
import LineChart from '../components/LineChart';
import IsinLogin from '../components/IsinLogin';
import IsinMap from '../components/IsinMap';
import IsinContinentCards from '../components/IsinContinentCards';
import IsinRank from '../components/IsinRank';
import IsinRules from '../components/IsinRules';
import { Place, When } from '../components/IsinPlace';
import './Search.css';
import './IsinTakibi.css';

// Şifreli ışın ve harita takibi. Kaydı VDS'deki bot tutar (twcu_isin.py), sayfa yalnız gösterir.
// Kendiliğinden yenileme 5 dakikada birdir: bot ngrok'un aylık istek sınırıyla çalışıyor.

const POLL = 5 * 60 * 1000;
const DAY = 86400;
const PAGE = 200;
const TRIBE_COLORS = ['#3987e5', '#d95926', '#199e70'];             // koyu haritada renk körlüğü denetiminden geçti
const LINE_COLORS = ['#0284c7', '#d97706', '#8b5cf6', '#059669'];
const OTHER_TYPES = ['yeniden', 'belirsiz', 'yeni_oyuncu', 'fetih', 'donen', 'silinen', 'yeni_barbar'];
const NONE = [];

const now = () => Math.floor(Date.now() / 1000);
const toInput = (ts) => new Date(ts * 1000 - new Date(ts * 1000).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const fromInput = (text) => (text ? Math.floor(new Date(text).getTime() / 1000) : null);

// ---------------------------------------------------------------------------
// TAKİP EKLEME VE LİSTE
// ---------------------------------------------------------------------------

const AddForm = ({ t, act, onDone }) => {
    const [form, setForm] = useState(() => ({ url: storage.get('lastWorldUrl', 'https://ptc1.tribalwars.com.pt/'), bas: toInput(now()), son: toInput(now() + 30 * DAY), dk: 5 }));
    const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
    const submit = async (e) => {
        e.preventDefault();
        if (await act('/takip', { url: form.url, bas: fromInput(form.bas), son: fromInput(form.son), dk: Number(form.dk) })) onDone();
    };
    return (
        <form className="hs-box hs-form" onSubmit={submit}>
            <label>{t('world')}<input type="text" value={form.url} onChange={set('url')} required /></label>
            <label>{t('start')}<input type="datetime-local" value={form.bas} onChange={set('bas')} required /></label>
            <label>{t('end')}<input type="datetime-local" value={form.son} onChange={set('son')} required /></label>
            <label className="it-short">{t('every')}
                <select value={form.dk} onChange={set('dk')}>{[3, 4, 5, 6].map((n) => <option key={n} value={n}>{t('min', { n })}</option>)}</select>
            </label>
            <button type="submit" className="hs-primary">{t('add')}</button>
            <p className="hs-note">{t('pastHint')} {t('localHint')}</p>
        </form>
    );
};

const statusOf = (w) => (w.durum !== 'acik' ? w.durum : w.bas > now() ? 'bekliyor' : w.hata ? 'hata' : 'acik');

const WorldCard = ({ w, t, format, active, onSelect }) => {
    const status = statusOf(w);
    return (
        <button type="button" className="it-world" aria-pressed={active} onClick={onSelect}>
            <span className="it-world-head"><strong>{w.dunya.toUpperCase()}</strong><span className={`it-status it-${status}`}>{t(`s_${status}`)}</span></span>
            <span>{format.time(w.bas)} – {format.time(w.son)}</span>
            <span>{t('lastScan')}: {w.son_an ? format.time(w.son_an) : t('never')}</span>
            <span className="it-world-counts">🚀 {format.number(w.olay.isin || 0)} · 🔄 {format.number(w.olay.yeniden || 0)} · ⚔️ {format.number(w.olay.fetih || 0)}</span>
            {w.hata_metni && <span className="it-world-error">{w.hata_metni}</span>}
            {w.durum === 'acik' && w.etkin_dk > w.dk && <span>{t('realEvery', { n: w.etkin_dk })}</span>}
            {w.durum === 'acik' && w.kaynak === 'dosya' && <span>{t('fromFile')}</span>}
        </button>
    );
};

// ---------------------------------------------------------------------------
// OLAY TABLOLARI
// ---------------------------------------------------------------------------

const EMPTY = { text: '', k: '', from: '', to: '' };

const filterEvents = (events, f, nameOf) => {
    const needle = cleanString(f.text);
    const from = fromInput(f.from) ?? 0;
    const to = fromInput(f.to) ?? Infinity;
    return events.filter((o) => o.an2 >= from && o.an1 <= to
        && (f.k === '' || o.from === Number(f.k) || o.to === Number(f.k))
        && (!f.only || f.only.has(o.no))
        && (!needle || [nameOf(o.s1), nameOf(o.s0), o.k0, o.k1, `${o.x1}|${o.y1}`, `${o.x2}|${o.y2}`, `${o.ix}|${o.iy}`]
            .some((v) => cleanString(v).includes(needle))));
};

const Filters = ({ t, value, onChange, events, children }) => {
    const ks = useMemo(() => [...new Set(events.flatMap((o) => [o.from, o.to]))].filter((k) => k !== null).sort((a, b) => a - b), [events]);
    const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
    return (
        <div className="hs-form it-filters">
            {children}
            <label>{t('search')}<input type="search" value={value.text} onChange={set('text')} /></label>
            <label className="it-short">{t('continents')}
                <select value={value.k} onChange={set('k')}><option value="">{t('allK')}</option>{ks.map((k) => <option key={k} value={k}>K{k}</option>)}</select>
            </label>
            <label>{t('from')}<input type="datetime-local" value={value.from} onChange={set('from')} /></label>
            <label>{t('to')}<input type="datetime-local" value={value.to} onChange={set('to')} /></label>
            {(value.text || value.k || value.from || value.to || value.only) && <button type="button" className="it-button" onClick={() => onChange(EMPTY)}>{t('clear')}</button>}
        </div>
    );
};

const Beams = ({ t, format, events, migrations, nameOf, tribeOf }) => {
    const [filter, setFilter] = useState(EMPTY);
    const [selected, setSelected] = useState(null);
    const [limit, setLimit] = useState(PAGE);
    const beams = useMemo(() => events.filter((o) => o.tur === 'isin'), [events]);
    const order = useMemo(() => {               // köyün kaçıncı ışını
        const count = new Map();
        return new Map(beams.map((o) => { count.set(o.koy, (count.get(o.koy) || 0) + 1); return [o.no, count.get(o.koy)]; }));
    }, [beams]);
    const shown = useMemo(() => filterEvents(beams, filter, nameOf), [beams, filter, nameOf]);
    const rows = useMemo(() => [...shown].reverse(), [shown]);
    const people = useMemo(() => new Set(shown.map((o) => o.s1)).size, [shown]);
    const days = useMemo(() => {
        const sums = new Map();
        rows.forEach((o) => {
            const day = format.day(o.an2);
            if (!sums.has(day)) sums.set(day, { n: 0, who: new Set(), to: new Map() });
            const s = sums.get(day);
            s.n += 1;
            s.who.add(o.s1);
            s.to.set(o.to, (s.to.get(o.to) || 0) + 1);
        });
        return [...sums];
    }, [rows, format]);
    const who = (o) => `${nameOf(o.s1)} (${o.k1 || t('noTribe')})`;
    const describeBeam = (o) => [who(o), `${o.x1}|${o.y1} → ${o.x2}|${o.y2}`, format.time(o.an2)];

    return (
        <>
            {migrations.length > 0 && <div className="it-migrations">{migrations.map((g) => (
                <div key={g.no} className="it-migration">
                    <div><strong>🚨 {t('mig')}</strong> {t('migText', { klan: g.klan, n: g.oyuncular.length, k: g.k })}
                        <small>{format.time(g.ilk)} – {format.time(g.son)} · {g.oyuncular.map(nameOf).join(', ')}</small></div>
                    <button type="button" className="it-button" onClick={() => setFilter({
                        ...EMPTY, only: new Set(beams.filter((o) => o.k1 === g.klan && o.to === g.k && o.an2 >= g.ilk && o.an2 <= g.son).map((o) => o.no)),
                    })}>{t('migShow')}</button>
                </div>
            ))}</div>}
            <div className="hs-box">
                <Filters t={t} value={filter} onChange={setFilter} events={beams} />
                <p className="it-scope">{t('shown', { n: format.number(rows.length), p: format.number(people) })}</p>
                {days.length > 0 && (
                    <details className="it-days"><summary>{t('byDay')}</summary>
                        <div className="hs-scroll it-table"><table className="hs-table">
                            <thead><tr>{['day', 'e_isin', 'players', 'target_k'].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
                            <tbody>{days.map(([day, s]) => (
                                <tr key={day}><td>{day}</td><td className="hs-num">{format.number(s.n)}</td><td className="hs-num">{format.number(s.who.size)}</td>
                                    <td className="hs-num">{[...s.to].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `K${k} ${n}`).join(' · ')}</td></tr>))}</tbody>
                        </table></div>
                    </details>
                )}
                {rows.length === 0 ? <p className="hs-note">{t('noBeams')}</p> : (
                    <>
                        <IsinMap t={t} villages={null} beams={shown} marks={NONE} describeBeam={describeBeam}
                            selected={selected} fitKey={shown.length} />
                        <div className="hs-scroll it-table">
                            <table className="hs-table">
                                <thead><tr>{['when', 'player', 'tribe', 'points', 'oldPlace', 'newPlace', 'dist', 'first'].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
                                <tbody>
                                    {rows.slice(0, limit).map((o) => (
                                        <tr key={o.no} className={o.no === selected ? 'it-selected' : ''} onClick={() => setSelected(o.no === selected ? null : o.no)}>
                                            <td><button type="button" className="it-link" aria-pressed={o.no === selected}><When o={o} format={format} /></button></td>
                                            <td><bdi>{nameOf(o.s1)}</bdi></td>
                                            <td><bdi>{o.k1 || t('noTribe')}</bdi></td>
                                            <td className="hs-num">{format.number(o.p2)}</td>
                                            <td><Place x={o.x1} y={o.y1} /></td>
                                            <td><Place x={o.x2} y={o.y2} /></td>
                                            <td className="hs-num">{format.number(Math.round(o.dist))}</td>
                                            <td><Place x={o.ix} y={o.iy} />{order.get(o.no) > 1 && <small> · {t('moved', { n: order.get(o.no) })}</small>}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {rows.length > limit && <button type="button" className="it-button" onClick={() => setLimit(limit + PAGE)}>{t('more', { n: Math.min(PAGE, rows.length - limit) })}</button>}
                    </>
                )}
            </div>
        </>
    );
};

const OtherEvents = ({ t, format, events, nameOf }) => {
    const [type, setType] = useState('yeniden');
    const [filter, setFilter] = useState(EMPTY);
    const [limit, setLimit] = useState(PAGE);
    const others = useMemo(() => events.filter((o) => (type === 'hepsi' ? o.tur !== 'isin' : o.tur === type)), [events, type]);
    const rows = useMemo(() => filterEvents(others, filter, nameOf).sort((a, b) => b.an2 - a.an2 || b.no - a.no), [others, filter, nameOf]);
    const counts = useMemo(() => events.reduce((sum, o) => ({ ...sum, [o.tur]: (sum[o.tur] || 0) + 1 }), {}), [events]);
    const person = (id, tribe) => (id === null ? '–' : id === 0 ? t('barb') : <><bdi>{nameOf(id)}</bdi> <small><bdi>{tribe || t('noTribe')}</bdi></small></>);
    return (
        <div className="hs-box">
            <Filters t={t} value={filter} onChange={setFilter} events={others}>
                <label className="it-short">{t('type')}
                    <select value={type} onChange={(e) => { setType(e.target.value); setLimit(PAGE); }}>
                        {OTHER_TYPES.map((k) => <option key={k} value={k}>{t(`e_${k}`)} ({format.number(counts[k] || 0)})</option>)}
                        <option value="hepsi">{t('allEvents')}</option>
                    </select>
                </label>
            </Filters>
            <p className="hs-note it-count">{t('shownEvents', { n: format.number(rows.length) })}{type === 'belirsiz' && ` · ${t('unclear')}`}</p>
            {rows.length === 0 ? <p className="hs-note">{t('noEvents')}</p> : (
                <div className="hs-scroll it-table">
                    <table className="hs-table">
                        <thead><tr>{['when', 'type', 'player', 'prevOwner', 'points', 'oldPlace', 'newPlace'].map((k) => <th key={k}>{t(k)}</th>)}</tr></thead>
                        <tbody>
                            {rows.slice(0, limit).map((o) => (
                                <tr key={o.no}>
                                    <td><When o={o} format={format} /></td>
                                    <td>{t(`e_${o.tur}`)}</td>
                                    <td>{person(o.s1, o.k1)}</td>
                                    <td>{['fetih', 'donen', 'silinen', 'belirsiz'].includes(o.tur) ? person(o.s0, o.k0) : '–'}</td>
                                    <td className="hs-num">{o.p1 !== null && o.p2 !== null && o.p1 !== o.p2 ? `${format.number(o.p1)} → ${format.number(o.p2)}` : format.number(o.p2 ?? o.p1)}</td>
                                    <td><Place x={o.x1} y={o.y1} /></td>
                                    <td><Place x={o.x2} y={o.y2} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {rows.length > limit && <button type="button" className="it-button" onClick={() => setLimit(limit + PAGE)}>{t('more', { n: Math.min(PAGE, rows.length - limit) })}</button>}
        </div>
    );
};

// ---------------------------------------------------------------------------
// KITALAR
// ---------------------------------------------------------------------------

// [anahtar, değer(kıta satırı, bütün kıtalar), yüzde mi]; satır: [oyuncu köyü, barbar, oyuncu, [[klan, köy]], barbar bonus, oyuncu bonus]
const share = (part, whole) => (whole ? (100 * part) / whole : 0);
const bonusOf = (v) => (v.length > 5 ? v[4] + v[5] : undefined);        // bonus sayılmayan eski kayıtta yok
const METRICS = [
    ['oyuncu_koy', (v) => v[0]], ['yogunluk', (v, all) => share(v[0], all[0]), true],
    ['barbar_koy', (v) => v[1]], ['barbar', (v) => share(v[1], v[0] + v[1]), true],
    ['bonus_koy', bonusOf], ['bonus', (v) => (bonusOf(v) === undefined ? undefined : share(bonusOf(v), v[0] + v[1])), true],
];
const WINDOWS = [0, 1, 6, 24, 72, 168];
const EMPTY_K = [0, 0, 0, [], 0, 0];
const sumAll = (ks) => Object.values(ks).reduce((a, v) => [a[0] + v[0], a[1] + v[1], 0, [], ...(v.length > 5 && a.length > 5 ? [a[4] + v[4], a[5] + v[5]] : [])], EMPTY_K);

const Continents = ({ t, format, data, base, events, nameOf, tribeOf }) => {
    const { seri, acilis, oyuncular } = data;
    const [hours, setHours] = useState(0);
    const [lastAt, last] = seri[seri.length - 1];
    const [firstAt, first] = useMemo(() => (hours ? [...seri].reverse().find(([ts]) => ts <= lastAt - hours * 3600 + 300) : null) || seri[0], [seri, hours, lastAt]);
    const [allNow, allOld] = useMemo(() => [sumAll(last), sumAll(first)], [last, first]);
    const rows = useMemo(() => Object.entries(last).map(([k, v]) => ({ k, v, old: first[k] || EMPTY_K })).sort((a, b) => b.v[0] - a.v[0]), [first, last]);
    const bonus = useMemo(() => (Object.values(last).every((v) => v.length > 5) ? Object.fromEntries(Object.entries(last).map(([k, v]) => [k, bonusOf(v)])) : undefined), [last]);
    const [picked, setPicked] = useState(() => rows.slice(0, 4).map((r) => r.k));
    const [metric, setMetric] = useState(0);
    const toggle = (k) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : p.length < 4 ? [...p, k] : p));
    // Renk kıtaya bağlıdır: seçim değişince kalanların rengi değişmesin
    const colors = useRef(new Map());
    picked.forEach((k) => {
        if (colors.current.has(k)) return;
        const used = new Set(picked.map((p) => colors.current.get(p)));
        colors.current.set(k, LINE_COLORS.find((c) => !used.has(c)));
    });
    [...colors.current.keys()].forEach((k) => { if (!picked.includes(k)) colors.current.delete(k); });
    const [metricKey, valueOf, isShare] = METRICS[metric];
    const series = useMemo(() => {
        const totals = seri.map(([, ks]) => sumAll(ks));
        return picked.map((k) => ({
            key: k, name: `K${k}`, color: colors.current.get(k),
            points: seri.map(([ts, ks], i) => [ts, valueOf(ks[k] || (totals[i].length > 5 ? EMPTY_K : EMPTY_K.slice(0, 4)), totals[i])]).filter(([, v]) => v !== undefined),
        }));
    }, [picked, valueOf, seri]);
    const chartFormat = useMemo(() => (isShare ? { ...format, number: format.percent, compact: format.percent } : format), [format, isShare]);
    const count = (now, old) => (now === undefined ? '–' : <>{format.number(now)}{old !== undefined && old !== now && <small> {format.signed(now - old)}</small>}</>);
    /** "%14,1 → %13,8"; aynı yazılıyorsa yalnız bugünkü */
    const became = (now, old) => {
        if (now === undefined) return '–';
        const [a, b] = [old === undefined ? null : format.percent(old), format.percent(now)];
        return a === null || a === b ? b : <><small>{a} →</small> {b}</>;
    };
    const cells = (v, old) => METRICS.map(([key, value, asShare]) => <td key={key} className="hs-num">{(asShare ? became : count)(value(v, allNow), value(old, allOld))}</td>);

    return (
        <div className="hs-box">
            <div className="hs-form it-rank-filters">
                <label className="it-short">{t('compare')}
                    <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>{WINDOWS.map((h) => <option key={h} value={h}>{h ? t('lastHours', { n: h }) : t('sinceStart')}</option>)}</select></label>
            </div>
            {base ? <IsinContinentCards {...{ t, format, base, events, bonus, nameOf, tribeOf }} since={firstAt} /> : <p className="hs-note" role="status">{t('wait')}</p>}
            <div className="hs-filters it-chart-head">
                <select value={metric} onChange={(e) => setMetric(Number(e.target.value))} aria-label={t('metric')}>
                    {METRICS.map(([key], i) => <option key={key} value={i}>{t(`m_${key}`)}</option>)}
                </select>
                <span className="hs-note">{t('pickK')}</span>
            </div>
            {seri.length < 3 ? <p className="hs-note">{t('chartWait')}</p>
                : <LineChart series={series} from={seri[0][0]} to={lastAt} format={chartFormat} label={t(`m_${metricKey}`)} />}
            <div className="hs-scroll it-table">
                <table className="hs-table">
                    <thead><tr><th>{t('continents')}</th>{METRICS.map(([key]) => <th key={key}>{t(`mc_${key}`)}</th>)}<th>{t('players')}</th><th>{t('leads')}</th><th>{t('opened')}</th></tr></thead>
                    <tbody>
                        <tr className="it-total"><td>{t('worldRow')}</td>{cells(allNow, allOld)}<td /><td /><td /></tr>
                        {rows.map(({ k, v, old }) => {
                            const open = acilis[k];
                            return (
                                <tr key={k}>
                                    <td><button type="button" className="it-link" aria-pressed={picked.includes(k)} onClick={() => toggle(k)}>
                                        <i className="it-key" style={{ background: picked.includes(k) ? colors.current.get(k) : 'transparent' }} />K{k}</button></td>
                                    {cells(v, old.length > 5 || first[k] ? old : EMPTY_K)}
                                    <td className="hs-num">{count(v[2], old[2])}</td>
                                    <td>{v[3].length ? v[3].slice(0, 3).map(([tag, n], i) => <span key={tag}>{i > 0 && ' · '}<bdi>{tag}</bdi> <small>{format.percent(share(n, v[0]))}</small></span>) : '–'}</td>
                                    <td>{!open ? '–' : !open[0] ? t('openedBefore') : <>{format.time(open[0])}{open[1] && (
                                        <small> · {open[2]}|{open[3]} · {t('via', { p: oyuncular[open[1]]?.[0] || `#${open[1]}`, e: t(`e_${open[4]}`) })}</small>)}</>}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <p className="hs-note it-count">{t('compareNote', { t: format.time(firstAt) })} {t('contNote')}</p>
        </div>
    );
};

// ---------------------------------------------------------------------------
// HARİTA ZAMAN ÇUBUĞU
// ---------------------------------------------------------------------------

const Timeline = ({ t, format, world, base, events, nameOf, tribeOf }) => {
    const { taban_an: start, son_an: end } = world;
    const [ts, setTs] = useState(end);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(1);
    const live = useMemo(() => events.filter((o) => !o.gecmis), [events]);
    const villages = useMemo(() => mapAt(base, live, ts), [base, live, ts]);
    const initial = useMemo(() => topTribes(mapAt(base, live, end), tribeOf, 40).map(([tag]) => tag), [base, live, end, tribeOf]);
    const [tribes, setTribes] = useState(() => [0, 1, 2].map((i) => initial[i] || null));

    // Baştan sona yaklaşık 20 saniye (hız 1)
    useEffect(() => {
        if (!playing) return undefined;
        const step = Math.max(60, ((end - start) / 200) * speed);
        const timer = setInterval(() => setTs((v) => Math.min(end, v + step)), 100);
        return () => clearInterval(timer);
    }, [playing, speed, start, end]);
    useEffect(() => { if (ts >= end) setPlaying(false); }, [ts, end]);

    const recent = useMemo(() => live.filter((o) => o.an2 <= ts && o.an2 > ts - DAY), [live, ts]);
    const beams = useMemo(() => recent.filter((o) => o.tur === 'isin'), [recent]);
    const marks = useMemo(() => recent.filter((o) => o.tur === 'fetih' || o.tur === 'yeni_oyuncu' || o.tur === 'yeniden')
        .map((o) => ({ x: o.x2, y: o.y2, type: o.tur === 'fetih' ? 'conq' : 'new' })), [recent]);
    const colorOf = useCallback((owner) => {
        const i = tribes.indexOf(tribeOf(owner) || undefined);
        return i < 0 ? null : TRIBE_COLORS[i];
    }, [tribes, tribeOf]);
    const describe = (id, [x, y, owner]) => [owner ? `${nameOf(owner)} (${tribeOf(owner) || t('noTribe')})` : t('barb'), `${x}|${y} · K${continent(x, y)}`];
    const describeBeam = (o) => [`🚀 ${nameOf(o.s1)} (${o.k1 || t('noTribe')})`, `${o.x1}|${o.y1} → ${o.x2}|${o.y2}`, format.time(o.an2)];
    const play = () => { if (!playing && ts >= end) setTs(start); setPlaying(!playing); };

    return (
        <div className="hs-box">
            <div className="it-player">
                <button type="button" className="hs-primary" onClick={play} disabled={end <= start}>{playing ? `⏸ ${t('pause')}` : `▶ ${t('play')}`}</button>
                <input type="range" min={start} max={Math.max(end, start + 1)} step={60} value={ts} onChange={(e) => { setPlaying(false); setTs(Math.min(end, Number(e.target.value))); }} aria-label={t('when')} />
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label={t('speed')}>{[0.25, 0.5, 1, 2].map((n) => <option key={n} value={n}>{n}×</option>)}</select>
                <strong className="hs-num">{format.time(ts)}</strong>
            </div>
            <div className="it-tribes">
                <span className="hs-note">{t('hiTribes')}</span>
                {tribes.map((tag, i) => (
                    <label key={TRIBE_COLORS[i]}><i className="it-key" style={{ background: TRIBE_COLORS[i] }} />
                        <select value={tag || ''} aria-label={t('addTribe')} onChange={(e) => setTribes(tribes.map((x, j) => (j === i ? e.target.value || null : x)))}>
                            <option value="">–</option>
                            {[...new Set([...initial, tag].filter(Boolean))].filter((x) => x === tag || !tribes.includes(x)).map((x) => <option key={x}>{x}</option>)}
                        </select>
                    </label>
                ))}
            </div>
            <IsinMap t={t} villages={villages} beams={beams} marks={marks} colorOf={colorOf} describe={describe} describeBeam={describeBeam} selected={null} fitKey={world.id} />
            <ul className="it-legend">
                <li><i className="it-square" style={{ background: '#8b8b98' }} />{t('l_player')}</li>
                <li><i className="it-square" style={{ background: '#33333c' }} />{t('l_barb')}</li>
                <li><b style={{ color: 'var(--gold)' }}>→</b>{t('l_beam')} ({format.number(beams.length)})</li>
                <li><b>○</b>{t('l_conq')} ({format.number(marks.filter((m) => m.type === 'conq').length)})</li>
                <li><b>+</b>{t('l_new')} ({format.number(marks.filter((m) => m.type === 'new').length)})</li>
                <li className="hs-note">{t('last24')}</li>
            </ul>
            <p className="hs-note">{t('mapHint')}</p>
        </div>
    );
};

// ---------------------------------------------------------------------------
// AYARLAR
// ---------------------------------------------------------------------------

const Settings = ({ t, world, act }) => {
    const [form, setForm] = useState(() => ({ son: toInput(world.son), dk: world.dk, dil: world.ayar.dil, goc_sayi: world.ayar.goc_sayi, goc_saat: world.ayar.goc_saat }));
    const [saved, setSaved] = useState(false);
    const set = (key) => (e) => { setSaved(false); setForm({ ...form, [key]: e.target.value }); };
    const run = (islem) => act(`/takip/${world.id}`, { islem });
    const submit = async (e) => {
        e.preventDefault();
        const { son, dk, ...ayar } = form;
        setSaved(await act(`/takip/${world.id}`, {
            // dakikaya yuvarlanan tarih, değiştirilmediyse olduğu gibi kalsın
            islem: 'kaydet', son: son === toInput(world.son) ? world.son : fromInput(son), dk: Number(dk), ayar: { ...world.ayar, ...ayar },
        }));
    };
    return (
        <form className="hs-box it-settings" onSubmit={submit}>
            <div className="hs-form">
                <label>{t('end')}<input type="datetime-local" value={form.son} onChange={set('son')} required /></label>
                <label className="it-short">{t('every')}<select value={form.dk} onChange={set('dk')}>{[3, 4, 5, 6].map((n) => <option key={n} value={n}>{t('min', { n })}</option>)}</select></label>
                <label className="it-short">{t('tgLang')}<select value={form.dil} onChange={set('dil')}><option value="tr">Türkçe</option><option value="en">English</option></select></label>
            </div>
            <h2>{t('mig')}</h2>
            <p className="hs-note">{t('migHint')}</p>
            <div className="hs-form">
                <label className="it-short">{t('migCount')}<input type="number" min="2" max="50" value={form.goc_sayi} onChange={set('goc_sayi')} required /></label>
                <label className="it-short">{t('migHours')}<input type="number" min="1" max="168" value={form.goc_saat} onChange={set('goc_saat')} required /></label>
            </div>
            <div className="it-actions">
                <button type="submit" className="hs-primary">{t('save')}</button>
                {saved && <span role="status">✅ {t('saved')}</span>}
                <span className="it-gap" />
                {world.durum === 'acik' && <button type="button" className="it-button" onClick={() => run('durdur')}>{t('stop')}</button>}
                {world.durum === 'durdu' && <button type="button" className="it-button" onClick={() => run('surdur')}>{t('resume')}</button>}
                <button type="button" className="it-button it-danger" onClick={() => window.confirm(t('delAsk', { w: world.dunya.toUpperCase() })) && run('sil')}>{t('del')}</button>
            </div>
        </form>
    );
};

// ---------------------------------------------------------------------------
// SAYFA
// ---------------------------------------------------------------------------

const TABS = ['beams', 'rank', 'cont', 'map', 'events', 'rules', 'set'];

const World = ({ t, lang, format, world, act, telegram, fail }) => {
    const [tab, setTab] = useState('beams');
    const [events, setEvents] = useState(null);
    const [migrations, setMigrations] = useState(NONE);
    const [names, setNames] = useState({});
    const [conts, setConts] = useState(null);
    const [base, setBase] = useState(null);
    const [rank, setRank] = useState(null);
    const [hours, setHours] = useState(24);
    const [draft, setDraft] = useState(null);           // sıralamadaki 🔔 ile başlanan kural
    const list = useRef(NONE);
    const { id, son_an: scanned } = world;
    const oldBot = !world.ayar.kurallar;                // VDS'de sıralamayı ve kuralları tanımayan eski sürüm
    const addNames = (more) => setNames((old) => ({ ...old, ...more }));

    // Yeni tarama olduysa yalnız sonraki olaylar istenir
    useEffect(() => {
        if (!scanned) return undefined;
        let alive = true;
        const last = list.current.length ? list.current[list.current.length - 1].no : 0;
        callIsin(`/takip/${id}/olaylar?sonra=${last}`).then((answer) => {
            if (!alive) return;
            list.current = last ? mergeEvents(list.current, answer) : readEvents(answer);
            addNames(answer.oyuncular);
            setMigrations(answer.goc);
            setEvents(list.current);
        }).catch((err) => alive && fail(err));
        return () => { alive = false; };
    }, [id, scanned, fail]);

    useEffect(() => {
        if (tab !== 'cont' || !scanned) return undefined;
        let alive = true;
        callIsin(`/takip/${id}/kitalar`).then((answer) => alive && setConts(answer)).catch((err) => alive && fail(err));
        return () => { alive = false; };
    }, [tab, id, scanned, fail]);

    useEffect(() => {
        if (!['map', 'rank', 'cont'].includes(tab) || !scanned || base) return undefined;
        let alive = true;
        callIsin(`/takip/${id}/harita`).then((answer) => {
            if (!alive) return;
            addNames(answer.oyuncular);
            setBase(answer.koyler);
        }).catch((err) => alive && fail(err));
        return () => { alive = false; };
    }, [tab, id, scanned, base, fail]);

    useEffect(() => {
        if ((tab !== 'rank' && tab !== 'rules') || !scanned || oldBot) return undefined;
        let alive = true;
        callIsin(`/takip/${id}/siralama?saat=${hours}`).then((answer) => {
            if (!alive) return;
            addNames(answer.adlar);
            setRank(answer);
        }).catch((err) => alive && fail(err));
        return () => { alive = false; };
    }, [tab, id, scanned, hours, oldBot, fail]);

    const options = useMemo(() => {
        const people = Object.values(rank?.adlar || {});
        const sorted = (list) => [...new Set(list)].filter(Boolean).sort((a, b) => a.localeCompare(b));
        return { oyuncu: sorted(people.map(([name]) => name)), klan: sorted(people.map(([, tribe]) => tribe)),
            kita: sorted((rank?.oyuncular || []).map(([, , , x, y]) => `K${continent(x, y)}`)) };
    }, [rank]);
    const addRule = (rule) => { setDraft(rule); setTab('rules'); };

    const live = useMemo(() => (events || NONE).filter((o) => !o.gecmis), [events]);
    const nameOf = useCallback((who) => (who ? names[who]?.[0] || `#${who}` : ''), [names]);
    const tribeOf = useCallback((who) => names[who]?.[1] || '', [names]);
    const ready = events && { beams: true, events: true, cont: conts?.seri.length, map: base, rank: base && rank }[tab];

    return (
        <section>
            <dl className="it-stats">
                {[['villages', world.sayi.koy], ['barbs', world.sayi.barbar], ['players', world.sayi.oyuncu], ['continents', world.sayi.kita], ['startPoints', world.baslangic]]
                    .map(([key, n]) => <div key={key}><dt>{t(key)}</dt><dd>{n ? format.number(n) : '–'}</dd></div>)}
            </dl>
            <div className="hs-switch hs-tabs it-tabs">
                {TABS.map((key) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{t(`t_${key}`)}</button>)}
            </div>
            {tab === 'set' ? <Settings t={t} world={world} act={act} />
                : (tab === 'rules' || tab === 'rank') && oldBot ? <p className="hs-notice">{t('oldBot')}</p>
                : tab === 'rules' ? <IsinRules {...{ t, lang, world, act, telegram, options, draft, fail }} onDraft={setDraft} />
                : !scanned ? <p className="hs-notice">{t('notYet')}</p>
                    : !ready ? <p className="hs-note" role="status">{t('wait')}</p>
                        : tab === 'beams' ? <Beams {...{ t, format, events, migrations, nameOf, tribeOf }} />
                            : tab === 'events' ? <OtherEvents {...{ t, format, events, nameOf }} />
                                : tab === 'cont' ? <Continents {...{ t, format, base, nameOf, tribeOf }} events={live} data={conts} />
                                    : tab === 'rank' ? <IsinRank {...{ t, format, world, base, hours }} events={live} data={rank} onHours={setHours} onRule={addRule} />
                                    : <Timeline {...{ t, format, world, base, events, nameOf, tribeOf }} />}
        </section>
    );
};

const IsinTakibi = () => {
    const { i18n } = useTranslation();
    const [lang, setLang] = useState(() => storage.get('isin_dil', null) || ((i18n.language || '').startsWith('tr') ? 'tr' : 'en'));
    const t = useMemo(() => isinText(lang), [lang]);
    const format = useMemo(() => {
        const hour = new Intl.DateTimeFormat(lang, { timeStyle: 'short' });
        const percent = new Intl.NumberFormat(lang, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
        return { ...createFormat(lang), hour: (ts) => hour.format(ts * 1000), percent: (n) => percent.format(n / 100) };
    }, [lang]);

    const [open, setOpen] = useState(hasSession);
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [chosen, setChosen] = useState(null);
    const [adding, setAdding] = useState(false);
    const [busy, setBusy] = useState(false);

    const fail = useCallback((err) => {
        setError(err.code || 'baglanti');
        if (err.code === 'giris') setOpen(false);
    }, []);

    const refresh = useCallback(async () => {
        setBusy(true);
        try {
            setData(await callIsin('/takipler'));
            setError('');
        } catch (err) {
            fail(err);
        }
        setBusy(false);
    }, [fail]);

    /** Değişiklik isteği; cevap güncel listedir. Başarısızsa false. */
    const act = useCallback(async (path, body) => {
        setBusy(true);
        try {
            setData(await callIsin(path, body));
            setError('');
            return true;
        } catch (err) {
            fail(err);
            return false;
        } finally {
            setBusy(false);
        }
    }, [fail]);

    useEffect(() => {
        if (!open) return undefined;
        refresh();
        const timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL);
        return () => clearInterval(timer);
    }, [open, refresh]);

    const chooseLang = (code) => { setLang(code); storage.set('isin_dil', code); };
    const worlds = data?.takipler || NONE;
    const world = worlds.find((w) => w.id === chosen) || worlds[0];

    return (
        <div className="hs-page it-page" lang={lang} dir="ltr">
            <header className="it-head">
                <h1>🚀 {t('title')}</h1>
                <Link to="/map-analysis">← {t('back')}</Link>
                <span className="it-gap" />
                <div className="hs-switch">{['tr', 'en'].map((code) => <button key={code} type="button" aria-pressed={lang === code} onClick={() => chooseLang(code)}>{code.toUpperCase()}</button>)}</div>
                {open && <button type="button" className="it-button" onClick={refresh} disabled={busy}>{busy ? t('wait') : t('refresh')}</button>}
                {open && <button type="button" className="it-button" onClick={() => logout().then(() => { setOpen(false); setData(null); setError(''); })}>{t('logout')}</button>}
            </header>

            {!open ? (
                <div className="hs-box"><IsinLogin text={{ title: t('title'), password: t('password'), enter: t('enter'), wait: t('wait') }}
                    error={error} errorText={(code) => t(`x_${code}`)} onDone={() => { setError(''); setOpen(true); }} /></div>
            ) : (
                <>
                    {error && <p className="hs-notice" role="alert">{t(`x_${error}`)}</p>}
                    {data?.devre > 0 && <p className="hs-notice">⏸ {t('paused', { t: format.time(data.devre) })}</p>}
                    {data && worlds.length === 0 && <p className="hs-note it-count">{t('none')}</p>}
                    <div className="it-worlds">
                        {worlds.map((w) => <WorldCard key={w.id} {...{ w, t, format }} active={w === world} onSelect={() => setChosen(w.id)} />)}
                        {data && worlds.length > 0 && <button type="button" className="it-world it-world-add" onClick={() => setAdding(!adding)}>{adding ? t('cancel') : `+ ${t('add')}`}</button>}
                    </div>
                    {data && (adding || worlds.length === 0) && <AddForm t={t} act={act} onDone={() => { setAdding(false); setChosen(null); }} />}
                    {world && <World key={world.id} {...{ t, lang, format, world, act, fail }} telegram={data.telegram} />}
                </>
            )}
        </div>
    );
};

export default IsinTakibi;
