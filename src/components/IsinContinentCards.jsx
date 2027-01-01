import React, { useMemo, useState } from 'react';
import { continent, mapAt } from '../utils/isinMap';
import { Place, When } from './IsinPlace';

// Harita Analizi'ndeki kıta kartlarının ışınlı hâli: klanların köy sayısının yanında o kıtaya gelen ve giden oyuncular.

const TOP = 5;            // her kartta en çok köyü olan bu kadar klan, ardından ışını olanlar
const MAX = 9;

const movesText = (t, row) => [['in', 'movedIn'], ['out', 'movedOut'], ['inside', 'movedInside']].filter(([key]) => row[key].size).map(([key, text]) => t(text, { n: row[key].size })).join(', ');

/** "Barbar: 129 (%1,2)" */
const Count = ({ name, n, whole, format }) => <>{name}: <b>{format.number(n)}</b> <small>({format.percent(whole ? (100 * n) / whole : 0)})</small></>;

const WorldCard = ({ t, format, world }) => {
    const all = world.owned + world.barbs;
    return (
        <article className="it-kcard it-kworld">
            <h3>{t('worldRow')}</h3>
            <p>{t('players')}: <b>{format.number(world.players)}</b> · 🎯 {t('perPlayer')}: <b>{world.players ? format.number(Math.round((10 * world.barbs) / world.players) / 10) : '–'}</b></p>
            <p>{t('villages')}: <b>{format.number(all)}</b> · <Count name={t('mc_oyuncu_koy')} n={world.owned} whole={all} format={format} /> · <Count name={t('mc_barbar_koy')} n={world.barbs} whole={all} format={format} />
                {world.bonus !== undefined && <> · <Count name={t('mc_bonus_koy')} n={world.bonus} whole={all} format={format} /></>}</p>
            {world.beams.length > 0 && <p>🚀 <span className="it-moves">{t('shown', { n: format.number(world.beams.length), p: format.number(new Set(world.beams.map((o) => o.s1)).size) })}</span></p>}
            <p className="hs-note">{t('shareNote')}</p>
        </article>
    );
};

const Card = ({ t, format, card, world, bonus, nameOf }) => {
    const [all, setAll] = useState(false);
    const shown = all ? card.tribes : card.tribes.filter((r, i) => i < TOP || r.beams.length).slice(0, MAX);
    return (
        <article className="it-kcard">
            <h3>K{card.k}</h3>
            <p><Count name={t('players')} n={card.players.size} whole={world.players} format={format} /></p>
            <p><Count name={t('barb')} n={card.barbs} whole={world.barbs} format={format} /></p>
            {bonus !== undefined && <p><Count name={t('bonusVillages')} n={bonus} whole={world.bonus} format={format} /></p>}
            <p>🎯 {t('perPlayer')}: <b>{card.players.size ? format.number(Math.round((10 * card.barbs) / card.players.size) / 10) : '–'}</b></p>
            {card.total.beams.length > 0 && <p>🚀 <span className="it-moves">{movesText(t, card.total)}</span></p>}
            <ul>
                {shown.map((r) => {
                    const line = <><bdi className="it-ktag">{r.tag || t('tribeless')}</bdi>: {t('nVillages', { n: format.number(r.count) })}{r.beams.length > 0 && <span className="it-moves"> ({movesText(t, r)})</span>}</>;
                    return (
                        <li key={r.tag}>{!r.beams.length ? line : (
                            <details><summary>{line}</summary>
                                {[...r.beams].reverse().map((o) => <div key={o.no}><bdi>{nameOf(o.s1)}</bdi> <Place x={o.x1} y={o.y1} /> → <Place x={o.x2} y={o.y2} /> <small><When o={o} format={format} /></small></div>)}
                            </details>)}</li>
                    );
                })}
            </ul>
            {card.tribes.length > shown.length && <button type="button" className="it-link" onClick={() => setAll(true)}>{t('moreTribes', { n: card.tribes.length - shown.length })}</button>}
        </article>
    );
};

/** bonus: {kıta: bonus köyü}, bot saymadıysa undefined · since: bu andan sonraki ışınlar sayılır. Oyuncu bugünkü klanında gösterilir. */
const IsinContinentCards = ({ t, format, base, events, since, bonus, nameOf, tribeOf }) => {
    const [cards, sums] = useMemo(() => {
        const ks = new Map();
        const row = (tag) => ({ tag, count: 0, in: new Set(), out: new Set(), inside: new Set(), beams: [] });
        const cardOf = (k) => {
            if (!ks.has(k)) ks.set(k, { k, players: new Set(), barbs: 0, rows: new Map(), total: row('') });
            return ks.get(k);
        };
        const rowOf = (card, tag) => {
            if (!card.rows.has(tag)) card.rows.set(tag, row(tag));
            return card.rows.get(tag);
        };
        const owners = new Set();
        const all = { owned: 0, barbs: 0, beams: events.filter((o) => o.tur === 'isin' && o.an2 > since) };
        for (const [x, y, owner] of mapAt(base, events, Infinity).values()) {
            const card = cardOf(continent(x, y));
            if (!owner) { card.barbs += 1; all.barbs += 1; continue; }
            owners.add(owner);
            all.owned += 1;
            card.players.add(owner);
            rowOf(card, tribeOf(owner)).count += 1;
        }
        const count = (k, o, key) => {
            const card = cardOf(k);
            [card.total, rowOf(card, tribeOf(o.s1))].forEach((r) => { r[key].add(o.s1); r.beams.push(o); });
        };
        all.beams.forEach((o) => {
            if (o.from === o.to) count(o.to, o, 'inside');
            else { count(o.to, o, 'in'); count(o.from, o, 'out'); }
        });
        return [[...ks.values()].map((card) => ({ ...card, tribes: [...card.rows.values()].sort((a, b) => b.count - a.count || b.beams.length - a.beams.length) }))
            .sort((a, b) => b.players.size - a.players.size || b.barbs - a.barbs), { ...all, players: owners.size }];
    }, [base, events, since, tribeOf]);
    const world = { ...sums, bonus: bonus && Object.values(bonus).reduce((a, b) => a + b, 0) };
    return (
        <div className="it-kcards">
            <WorldCard {...{ t, format, world }} />
            {cards.map((card) => <Card key={card.k} {...{ t, format, card, world, nameOf }} bonus={bonus && (bonus[card.k] || 0)} />)}
        </div>
    );
};

export default IsinContinentCards;
