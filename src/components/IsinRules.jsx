import React, { useEffect, useId, useState } from 'react';
import { callIsin } from '../utils/isinApi';

// Bildirim kuralları: her kuralın türü, süzgeçleri ve gideceği yer ayrıdır. Kuralları bot işletir (twcu_isin.py bildir).

const TYPES = ['olay', 'goc', 'rapor', 'oran'];
const EVENTS = ['isin', 'yeniden', 'fetih', 'yeni_oyuncu', 'donen', 'silinen', 'belirsiz', 'yeni_barbar'];
const SECTIONS = ['ozet', 'kita', 'klan', 'oyuncu', 'isin', 'izle'];
const METRICS = ['yogunluk', 'barbar', 'bonus', 'klan_pay', 'oyuncu_koy', 'barbar_koy', 'bonus_koy'];
const HOURS = [1, 2, 3, 4, 6, 8, 12, 24];
const TARGETS = { tg: 'Telegram', wa: 'WhatsApp', iki: 'Telegram + WhatsApp' };
const MAX = 20;

const BLANK = {
    tur: 'olay', ad: '', acik: true, hedef: 'tg', klan: [], oyuncu: [], kita: [], olaylar: ['isin'], yon: 'iki',
    saat: 1, bolumler: ['ozet', 'kita', 'klan', 'isin'], sayi: 10, olcu: 'yogunluk', fark: 1,
};
const PRESETS = [
    ['p_kita', { tur: 'olay', olaylar: ['isin'], yon: 'gelen' }], ['p_klan', { tur: 'olay', olaylar: ['isin'] }],
    ['p_oyuncu', { tur: 'olay', olaylar: ['isin', 'yeniden', 'fetih'] }], ['p_goc', { tur: 'goc' }],
    ['p_rapor', { tur: 'rapor', saat: 1 }], ['p_izle', { tur: 'rapor', saat: 1, bolumler: ['izle', 'isin'] }], ['p_oran', { tur: 'oran' }],
];

const toggleIn = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Çoklu seçim: yazıp Enter'a basılır ya da listeden seçilir. known varsa içinde olmayan işaretlenir. */
const TagInput = ({ label, hint, value, onChange, options, clean = (x) => x.trim(), unknown }) => {
    const [text, setText] = useState('');
    const id = useId();
    const known = new Set(options.map((x) => x.toLowerCase()));
    const add = (raw) => {
        const more = raw.split(',').map(clean).filter((x) => x && !value.some((y) => y.toLowerCase() === x.toLowerCase()));
        if (more.length) onChange([...value, ...new Set(more)]);
        setText('');
    };
    return (
        <div className="it-tags">
            <label htmlFor={id}>{label}</label>
            <div>
                {value.map((x) => (
                    <button key={x} type="button" className={`it-tag${known.size && !known.has(x.toLowerCase()) ? ' it-unknown' : ''}`}
                        title={known.size && !known.has(x.toLowerCase()) ? unknown : undefined} onClick={() => onChange(value.filter((y) => y !== x))}><bdi>{x}</bdi> ✕</button>
                ))}
                <input id={id} type="text" list={`${id}l`} value={text} placeholder={value.length ? '' : hint} autoComplete="off"
                    onChange={(e) => (known.has(e.target.value.toLowerCase()) && e.nativeEvent.inputType !== 'insertText' && e.nativeEvent.inputType !== 'deleteContentBackward' ? add(e.target.value) : setText(e.target.value))}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); } }} onBlur={() => add(text)} />
                <datalist id={`${id}l`}>{options.slice(0, 3000).map((x) => <option key={x} value={x} />)}</datalist>
            </div>
        </div>
    );
};

const Checks = ({ label, items, value, onChange, name }) => (
    <fieldset className="it-checks"><legend>{label}</legend>
        {items.map((x) => <label key={x}><input type="checkbox" checked={value.includes(x)} onChange={() => onChange(toggleIn(value, x))} />{name(x)}</label>)}
    </fieldset>
);

const Bold = ({ text }) => text.split(/\*([^*\n]+)\*/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

const describeRule = (k, t) => {
    const parts = k.tur === 'olay' ? [k.olaylar.map((x) => t(`e_${x}`)).join(', ')]
        : k.tur === 'rapor' ? [t('everyHours', { n: k.saat }), k.bolumler.map((x) => t(`b_${x}`)).join(', ')]
            : k.tur === 'oran' ? [t(`m_${k.olcu}`), `± ${k.fark}`] : [];
    if (k.klan.length) parts.push(`${t('tribe')}: ${k.klan.join(', ')}`);
    if (k.oyuncu.length && k.tur !== 'goc' && k.tur !== 'oran') parts.push(`${t('player')}: ${k.oyuncu.join(', ')}`);
    if (k.kita.length) parts.push(k.kita.map((x) => `K${x}`).join(', ') + (k.tur === 'olay' && k.yon !== 'iki' ? ` (${t(`y_${k.yon}`)})` : ''));
    return parts.filter(Boolean).join(' · ');
};

const Editor = ({ t, lang, worldId, rule, options, onSave, onCancel, fail }) => {
    const [form, setForm] = useState({ ...BLANK, ...rule });
    const [sample, setSample] = useState(null);         // null | 'bekle' | { yazilar, giden }
    const put = (more) => { setSample(null); setForm({ ...form, ...more }); };
    const set = (key) => (e) => put({ [key]: e.target.value });
    const build = () => ({ ...form, saat: Number(form.saat), sayi: Number(form.sayi), fark: Number(String(form.fark).replace(',', '.')), kita: form.kita.map(Number) });
    const show = async (send) => {
        setSample('bekle');
        try {
            setSample(await callIsin(`/takip/${worldId}/dene`, { kural: build(), dil: lang, gonder: send }));
        } catch (err) {
            setSample(null);
            fail(err);
        }
    };
    const { tur } = form;
    const needTribe = tur === 'oran' && form.olcu === 'klan_pay';
    const missing = (needTribe && !form.klan.length) || (tur === 'olay' && !form.olaylar.length) || (tur === 'rapor' && !form.bolumler.length)
        || (tur === 'rapor' && form.bolumler.includes('izle') && !form.klan.length && !form.oyuncu.length);
    return (
        <form className="it-rule-form" onSubmit={(e) => { e.preventDefault(); onSave(build()); }}>
            <div className="hs-form">
                <label>{t('ruleType')}<select value={tur} onChange={set('tur')}>{TYPES.map((x) => <option key={x} value={x}>{t(`r_${x}`)}</option>)}</select></label>
                <label>{t('ruleName')}<input type="text" maxLength={40} value={form.ad} onChange={set('ad')} /></label>
                <label>{t('target')}<select value={form.hedef} onChange={set('hedef')}>{Object.entries(TARGETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <p className="hs-note">{t(`rh_${tur}`)}</p>
            {tur === 'olay' && <Checks label={t('events')} items={EVENTS} value={form.olaylar} onChange={(olaylar) => put({ olaylar })} name={(x) => t(`e_${x}`)} />}
            {tur === 'rapor' && (
                <>
                    <div className="hs-form">
                        <label className="it-short">{t('howOften')}<select value={form.saat} onChange={set('saat')}>{HOURS.map((n) => <option key={n} value={n}>{t('everyHours', { n })}</option>)}</select></label>
                        <label className="it-short">{t('topN')}<select value={form.sayi} onChange={set('sayi')}>{[3, 5, 10, 15, 20].map((n) => <option key={n}>{n}</option>)}</select></label>
                    </div>
                    <Checks label={t('sections')} items={SECTIONS} value={form.bolumler} onChange={(bolumler) => put({ bolumler })} name={(x) => t(`b_${x}`)} />
                </>
            )}
            {tur === 'oran' && (
                <div className="hs-form">
                    <label>{t('metric')}<select value={form.olcu} onChange={set('olcu')}>{METRICS.map((x) => <option key={x} value={x}>{t(`m_${x}`)}</option>)}</select></label>
                    <label>{t(form.olcu.endsWith('_koy') ? 'diffCount' : 'diffPercent')}<input type="number" min="0.1" max="10000" step="0.1" value={form.fark} onChange={set('fark')} required /></label>
                </div>
            )}
            {(tur !== 'oran' || needTribe) && <TagInput label={t(tur === 'rapor' ? 'watchTribes' : 'tribes')} hint={t(needTribe || tur === 'rapor' ? 'tagHint' : 'tagAll')} unknown={t('unknownTag')}
                value={form.klan} onChange={(klan) => put({ klan })} options={options.klan} />}
            {(tur === 'olay' || tur === 'rapor') && <TagInput label={t(tur === 'rapor' ? 'watchPlayers' : 'players')} hint={t(tur === 'rapor' ? 'tagHint' : 'tagAll')} unknown={t('unknownTag')}
                value={form.oyuncu} onChange={(oyuncu) => put({ oyuncu })} options={options.oyuncu} />}
            <TagInput label={t('continents')} hint={t('kHint')} value={form.kita.map((x) => `K${x}`)} options={options.kita} unknown={t('unknownK')}
                clean={(x) => (/^k?\d{1,2}$/i.test(x.trim()) ? `K${Number(x.trim().replace(/k/i, ''))}` : '')} onChange={(kita) => put({ kita: kita.map((x) => x.slice(1)) })} />
            {tur === 'olay' && form.kita.length > 0 && (
                <div className="hs-form"><label className="it-short">{t('direction')}<select value={form.yon} onChange={set('yon')}>{['iki', 'gelen', 'giden'].map((x) => <option key={x} value={x}>{t(`y_${x}`)}</option>)}</select></label></div>
            )}
            {tur === 'olay' && form.klan.length > 0 && form.oyuncu.length > 0 && <p className="hs-note">{t('eitherNote')}</p>}
            {missing && <p className="hs-note">{t('ruleMissing')}</p>}
            <div className="it-actions">
                <button type="submit" className="hs-primary" disabled={missing}>{t('save')}</button>
                <button type="button" className="it-button" onClick={onCancel}>{t('cancel')}</button>
                <span className="it-gap" />
                <button type="button" className="it-button" disabled={missing || sample === 'bekle'} onClick={() => show(false)}>{t('preview')}</button>
                <button type="button" className="it-button" disabled={missing || sample === 'bekle'} onClick={() => show(true)}>{t('sendTest', { y: TARGETS[form.hedef] })}</button>
            </div>
            {sample === 'bekle' && <p className="hs-note" role="status">{t('wait')}</p>}
            {sample?.yazilar && (
                <div className="it-samples" role="status">
                    {sample.giden > 0 && <p className="hs-note">✅ {t('sentTest')}</p>}
                    {sample.yazilar.length === 0 && <p className="hs-note">{t('noSample')}</p>}
                    {sample.yazilar.map((text, i) => <pre key={i} className="it-sample"><Bold text={text} /></pre>)}
                </div>
            )}
        </form>
    );
};

const IsinRules = ({ t, lang, world, act, telegram, options, draft, onDraft, fail }) => {
    const [editing, setEditing] = useState(null);       // { index: sıra | -1, rule }
    const rules = world.ayar.kurallar;
    useEffect(() => {
        if (!draft) return;
        setEditing({ index: -1, rule: draft });
        onDraft(null);
    }, [draft, onDraft]);

    const store = (kurallar) => act(`/takip/${world.id}`, { islem: 'kaydet', ayar: { ...world.ayar, kurallar } });
    const save = async (rule) => {
        if (await store(editing.index < 0 ? [...rules, rule] : rules.map((k, i) => (i === editing.index ? { ...rule, id: k.id } : k)))) setEditing(null);
    };
    const editor = editing && (
        <Editor key={`${editing.index}${editing.rule.tur}${JSON.stringify(editing.rule)}`} {...{ t, lang, options, fail }} worldId={world.id} rule={editing.rule} onSave={save} onCancel={() => setEditing(null)} />
    );
    return (
        <div className="hs-box it-rules">
            {!telegram && <p className="hs-notice">{t('noTg')}</p>}
            <p className="hs-note">{t('rulesHint')}</p>
            {rules.length === 0 && <p className="hs-note">{t('noRules')}</p>}
            {rules.map((k, i) => (editing?.index === i ? <div key={k.id} className="it-rule">{editor}</div> : (
                <div key={k.id} className={`it-rule${k.acik ? '' : ' it-off'}`}>
                    <input type="checkbox" checked={k.acik} aria-label={`${t('ruleOn')}: ${k.ad || t(`r_${k.tur}`)}`} title={t('ruleOn')}
                        onChange={() => store(rules.map((x, j) => (j === i ? { ...x, acik: !x.acik } : x)))} />
                    <div><strong>{k.ad || t(`r_${k.tur}`)}</strong> <span className="it-status">{TARGETS[k.hedef]}</span>
                        <small>{[k.ad && t(`r_${k.tur}`), describeRule(k, t)].filter(Boolean).join(' · ')}</small></div>
                    <button type="button" className="it-button" onClick={() => setEditing({ index: i, rule: k })}>{t('edit')}</button>
                    <button type="button" className="it-button it-danger" onClick={() => store(rules.filter((_, j) => j !== i))}>{t('del')}</button>
                </div>
            )))}
            {editing?.index === -1 ? <div className="it-rule">{editor}</div> : rules.length < MAX && (
                <div className="it-presets"><span>{t('newRule')}</span>
                    {PRESETS.map(([key, rule]) => <button key={key} type="button" className="it-button" onClick={() => setEditing({ index: -1, rule })}>{t(key)}</button>)}</div>
            )}
        </div>
    );
};

export default IsinRules;
