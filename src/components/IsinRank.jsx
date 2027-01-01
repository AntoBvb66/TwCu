import React, { useCallback, useMemo, useState } from 'react';
import { continent, mapAt } from '../utils/isinMap';
import { cleanString } from '../utils/twApi';
import { Place, When } from './IsinPlace';
import IsinMap from './IsinMap';

// Klan ve oyuncu sıralaması: puan, köy, kıtalara dağılım, kim ışın attı / atmadı. Seçilenler haritada renklenir.

const COLORS = ['#3987e5', '#d95926', '#199e70'];       // koyu haritada renk körlüğü denetiminden geçti
const LIMITS = [20, 50, 100, 0];
const HOURS = [1, 6, 24, 72, 168, 0];
const RING_MAX = 80;                                    // daha çok köyde halkalar haritayı kapatır

const spreadText = (spread, total, format) => [...spread].sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([k, n]) => `K${k} ${format.percent((100 * n) / total)}`).join(' · ');

const Change = ({ now, old, format }) => (old === null || old === undefined || old === now ? null
    : <small className={now > old ? 'it-up' : 'it-down'}> {format.signed(now - old)}</small>);

const IsinRank = ({ t, format, world, base, events, data, hours, onHours, onRule }) => {
    const [mode, setMode] = useState('klan');
    const [limit, setLimit] = useState(20);
    const [text, setText] = useState('');
    const [moved, setMoved] = useState('');             // '' | 'evet' | 'hayir'
    const [tribe, setTribe] = useState('');             // yalnız bu klanın oyuncuları
    const [picks, setPicks] = useState(null);           // ['k:KLAN' | 'o:oyuncu']; null = ilk üç klan

    const villages = useMemo(() => mapAt(base, events, Infinity), [base, events]);
    const players = useMemo(() => {
        const beams = new Map();
        events.forEach((o) => { if (o.tur === 'isin') beams.set(o.s1, [...(beams.get(o.s1) || []), o]); });
        const spread = new Map();
        for (const [x, y, owner] of villages.values()) {
            if (!owner) continue;
            if (!spread.has(owner)) spread.set(owner, new Map());
            const own = spread.get(owner);
            own.set(continent(x, y), (own.get(continent(x, y)) || 0) + 1);
        }
        return data.oyuncular.map(([id, points, count, x, y, oldPoints, oldCount], i) => ({
            key: `o:${id}`, id, rank: i + 1, name: data.adlar[id]?.[0] || `#${id}`, tribe: data.adlar[id]?.[1] || '',
            points, count, x, y, oldPoints, oldCount, beams: beams.get(id) || [], spread: spread.get(id) || new Map(),
        }));
    }, [data, events, villages]);

    const tribes = useMemo(() => {
        const sums = new Map();
        players.forEach((p) => {
            if (!p.tribe) return;
            if (!sums.has(p.tribe)) sums.set(p.tribe, { key: `k:${p.tribe}`, name: p.tribe, tribe: p.tribe, points: 0, count: 0, members: 0, movers: 0, beams: [], spread: new Map() });
            const s = sums.get(p.tribe);
            s.points += p.points;
            s.count += p.count;
            s.members += 1;
            s.movers += p.beams.length ? 1 : 0;
            s.beams.push(...p.beams);
            p.spread.forEach((n, k) => s.spread.set(k, (s.spread.get(k) || 0) + n));
        });
        return [...sums.values()].sort((a, b) => b.points - a.points).map((s, i) => {
            const [oldPoints, oldCount, oldMembers] = data.klanlar[s.name] || [];
            return { ...s, rank: i + 1, oldPoints, oldCount, oldMembers, last: s.beams.reduce((a, o) => (!a || o.an2 > a.an2 ? o : a), null) };
        });
    }, [players, data]);

    const list = mode === 'klan' ? tribes : players;
    const needle = cleanString(text);
    const found = list.filter((r) => (!needle || cleanString(r.name).includes(needle) || (mode === 'oyuncu' && cleanString(r.tribe).includes(needle)))
        && (mode === 'klan' || !tribe || r.tribe === tribe) && (!moved || (r.beams.length > 0) === (moved === 'evet')));
    const rows = limit ? found.slice(0, limit) : found;
    const scope = mode === 'klan' ? null : tribe ? players.filter((p) => p.tribe === tribe) : players;
    const movers = scope?.filter((p) => p.beams.length).length;

    // ---- harita
    const chosen = picks || tribes.slice(0, 3).map((r) => r.key);
    const byOwner = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
    const indexOf = useCallback((owner) => {
        const p = byOwner.get(owner);
        const own = chosen.indexOf(`o:${owner}`);
        return own >= 0 || !p?.tribe ? own : chosen.indexOf(`k:${p.tribe}`);
    }, [byOwner, chosen.join()]);
    const colorOf = useCallback((owner) => COLORS[indexOf(owner)] || null, [indexOf]);
    const marks = useMemo(() => {
        const own = [...villages.values()].filter((v) => v[2] && indexOf(v[2]) >= 0);
        return own.length > RING_MAX ? [] : own.map(([x, y, owner]) => ({ x, y, type: 'pick', color: colorOf(owner) }));
    }, [villages, indexOf, colorOf]);
    const beams = useMemo(() => events.filter((o) => o.tur === 'isin' && indexOf(o.s1) >= 0), [events, indexOf]);
    const toggle = (key) => setPicks(chosen.includes(key) ? chosen.filter((x) => x !== key) : [...chosen, key].slice(-3));
    const label = (key) => (key.startsWith('k:') ? key.slice(2) : byOwner.get(Number(key.slice(2)))?.name || key);
    const who = (id) => `${byOwner.get(id)?.name || `#${id}`} (${byOwner.get(id)?.tribe || t('noTribe')})`;
    const describe = (id, [x, y, owner]) => [owner ? who(owner) : t('barb'), `${x}|${y} · K${continent(x, y)}`];
    const describeBeam = (o) => [`🚀 ${who(o.s1)}`, `${o.x1}|${o.y1} → ${o.x2}|${o.y2}`, format.time(o.an2)];

    const change = (next) => { setPicks(next === 'klan' ? null : players.slice(0, 3).map((p) => p.key)); setMode(next); setTribe(''); setText(''); setMoved(''); setLimit(20); };
    const openTribe = (tag) => { setMode('oyuncu'); setTribe(tag); setText(''); setMoved(''); setLimit(0); setPicks([`k:${tag}`]); };
    const pickCell = (r) => (
        <button type="button" className="it-link it-pick" aria-pressed={chosen.includes(r.key)} onClick={() => toggle(r.key)} title={t('onMap')} aria-label={`${t('onMap')}: ${r.name}`}>
            <i className="it-key" style={{ background: chosen.includes(r.key) ? COLORS[chosen.indexOf(r.key)] : 'transparent' }} />{r.rank}
        </button>
    );
    const bell = (r, rule) => <button type="button" className="it-link" onClick={() => onRule(rule)} title={t('bell')} aria-label={`${t('bell')}: ${r.name}`}>🔔</button>;

    return (
        <div className="hs-box">
            <div className="it-chart-head">
                <div className="hs-switch">{['klan', 'oyuncu'].map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => change(m)}>{t(`rank_${m}`)}</button>)}</div>
                <div className="hs-form it-rank-filters">
                    <label className="it-short">{t('compare')}
                        <select value={hours} onChange={(e) => onHours(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{h ? t('lastHours', { n: h }) : t('sinceStart')}</option>)}</select></label>
                    <label className="it-short">{t('movedFilter')}
                        <select value={moved} onChange={(e) => setMoved(e.target.value)}><option value="">{t('all')}</option><option value="evet">{t('movedYes')}</option><option value="hayir">{t('movedNo')}</option></select></label>
                    <label className="it-short">{t('rowsN')}
                        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>{LIMITS.map((n) => <option key={n} value={n}>{n || t('all')}</option>)}</select></label>
                    <label className="it-short">{t('find')}<input type="search" value={text} onChange={(e) => setText(e.target.value)} /></label>
                </div>
            </div>

            <IsinMap t={t} villages={villages} beams={beams} marks={marks} colorOf={colorOf} describe={describe} describeBeam={describeBeam} selected={null} fitKey={world.id} />
            <ul className="it-legend">
                {chosen.map((key, i) => <li key={key}><i className="it-square" style={{ background: COLORS[i] }} /><bdi>{label(key)}</bdi></li>)}
                <li><i className="it-square" style={{ background: '#8b8b98' }} />{t('l_player')}</li>
                <li><i className="it-square" style={{ background: '#33333c' }} />{t('l_barb')}</li>
                <li><b style={{ color: 'var(--gold)' }}>→</b>{t('l_beam')} ({format.number(beams.length)})</li>
                <li className="hs-note">{t('pickHint')}</li>
            </ul>

            {scope && (
                <p className="it-scope">
                    {tribe && <><strong><bdi>{tribe}</bdi></strong> <button type="button" className="it-button" onClick={() => change('klan')}>← {t('rank_klan')}</button> </>}
                    {t('scope', { n: format.number(scope.length), a: format.number(movers), y: format.percent(scope.length ? (100 * movers) / scope.length : 0), b: format.number(scope.length - movers) })}
                </p>
            )}
            <div className="hs-scroll it-table it-rank">
                <table className="hs-table">
                    {mode === 'klan' ? (
                        <>
                            <thead><tr>{['#', 'tribe', 'points', 'villages', 'players', 'spread', 'movedCol', 'lastMove'].map((k) => <th key={k}>{k === '#' ? k : t(k)}</th>)}<th /></tr></thead>
                            <tbody>{rows.map((r) => (
                                <tr key={r.key}>
                                    <td>{pickCell(r)}</td>
                                    <td><button type="button" className="it-link it-name" onClick={() => openTribe(r.name)}><bdi>{r.name}</bdi></button></td>
                                    <td className="hs-num">{format.number(r.points)}<Change now={r.points} old={r.oldPoints} format={format} /></td>
                                    <td className="hs-num">{format.number(r.count)}<Change now={r.count} old={r.oldCount} format={format} /></td>
                                    <td className="hs-num">{format.number(r.members)}<Change now={r.members} old={r.oldMembers} format={format} /></td>
                                    <td className="hs-num">{spreadText(r.spread, r.count, format)}</td>
                                    <td className="hs-num">{r.movers} / {r.members} <small>{format.percent((100 * r.movers) / r.members)}</small></td>
                                    <td>{r.last ? <><When o={r.last} format={format} /> <small>K{r.last.from} → K{r.last.to}</small></> : '–'}</td>
                                    <td>{bell(r, { tur: 'olay', klan: [r.name] })}</td>
                                </tr>
                            ))}</tbody>
                        </>
                    ) : (
                        <>
                            <thead><tr>{['#', 'player', 'tribe', 'points', 'villages', 'mainPlace', 'spread', 'moves'].map((k) => <th key={k}>{k === '#' ? k : t(k)}</th>)}<th /></tr></thead>
                            <tbody>{rows.map((r) => (
                                <tr key={r.key}>
                                    <td>{pickCell(r)}</td>
                                    <td><bdi>{r.name}</bdi></td>
                                    <td>{r.tribe ? <button type="button" className="it-link" onClick={() => openTribe(r.tribe)}><bdi>{r.tribe}</bdi></button> : t('noTribe')}</td>
                                    <td className="hs-num">{format.number(r.points)}<Change now={r.points} old={r.oldPoints} format={format} /></td>
                                    <td className="hs-num">{format.number(r.count)}<Change now={r.count} old={r.oldCount} format={format} /></td>
                                    <td><Place x={r.x} y={r.y} /></td>
                                    <td className="hs-num">{spreadText(r.spread, r.count, format)}</td>
                                    <td>{r.beams.length ? r.beams.slice(-3).reverse().map((o) => (
                                        <div key={o.no}><When o={o} format={format} /> <Place x={o.x1} y={o.y1} /> → <Place x={o.x2} y={o.y2} /></div>)) : <small>{t('notMoved')}</small>}</td>
                                    <td>{bell(r, { tur: 'olay', oyuncu: [r.name], olaylar: ['isin', 'yeniden', 'fetih'] })}</td>
                                </tr>
                            ))}</tbody>
                        </>
                    )}
                </table>
            </div>
            <p className="hs-note it-count">{t('rankNote', { n: format.number(rows.length), b: format.number(found.length) })} {data.eski_an ? t('compareNote', { t: format.time(data.eski_an) }) : t('compareWait')}</p>
        </div>
    );
};

export default IsinRank;
