import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cleanWorldUrl, extractWorldId, fetchWorldData, findAllyByTag, findPlayerByName } from '../utils/twApi';
import { LIMITS, MAX_AREAS, MAX_WARS, clampField, newArea, newWar, splitNames } from '../utils/watchSettings';
import './WatchCards.css';

// Bildirim Ayarları'nın iki kartı. onChange, listeyi alıp yenisini döndüren bir işlev bekler:
// ad denetimi bitene kadar yapılan başka değişiklikler kaybolmasın.

const editor = (onChange) => ({
    add: (item) => onChange((list) => [...list, item]),
    remove: (id) => onChange((list) => list.filter((item) => item.id !== id)),
    set: (id, patch) => onChange((list) => list.map((item) => (item.id === id ? { ...item, ...patch } : item))),
});

const Toggle = ({ label, checked, onChange, children }) => (
    <div className="watch-toggle">
        <label className="modern-toggle">
            <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
            <div className="toggle-slider"></div>
            <span className="toggle-label">{label}</span>
        </label>
        {checked && children}
    </div>
);

const NumberField = ({ label, field, item, set }) => (
    <label className="watch-field">
        <span>{label}</span>
        <input type="number" className="twcu-input" min={LIMITS[field][0]} max={LIMITS[field][1]} value={item[field]}
            onChange={(e) => set(item.id, { [field]: e.target.value })}
            onBlur={(e) => set(item.id, { [field]: clampField(field, e.target.value) })} />
    </label>
);

const Card = ({ title, desc, items, max, addLabel, onAdd, onRemove, children }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'notificationSettings' });
    return (
        <div className="section-block">
            <h3 className="section-title watch-title">{title}</h3>
            <p className="watch-desc">{desc}</p>
            {items.map((item) => (
                <div key={item.id} className="watch-item">
                    {children(item)}
                    <button type="button" className="watch-remove" onClick={() => onRemove(item.id)}>✕ {t('common.delete')}</button>
                </div>
            ))}
            {items.length < max && (
                <button type="button" className="watch-add" onClick={onAdd}>+ {addLabel}</button>
            )}
        </div>
    );
};

/** Yazılan koordinatın çevresinde yeni barbar, barbara dönen köy, fetih ve puan düşüşü. */
export const AreaWatch = ({ value, onChange }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'notificationSettings.area' });
    const { add, remove, set } = editor(onChange);
    const range = (field) => `${LIMITS[field][0]}–${LIMITS[field][1]}`;

    return (
        <Card title={t('title')} desc={t('desc')} items={value} max={MAX_AREAS}
            addLabel={t('add')} onAdd={() => add(newArea())} onRemove={remove}>
            {(area) => (
                <>
                    <div className="watch-fields">
                        <label className="watch-field">
                            <span>{t('coord')}</span>
                            <input type="text" className="twcu-input" dir="ltr" placeholder="500|500" value={area.coord}
                                onChange={(e) => set(area.id, { coord: e.target.value })} />
                        </label>
                        <NumberField label={`${t('radius')} · ${range('radius')}`} field="radius" item={area} set={set} />
                        <NumberField label={`${t('minutes')} · ${range('minutes')}`} field="minutes" item={area} set={set} />
                    </div>
                    <div className="watch-toggles">
                        <Toggle label={t('newBarb')} checked={area.newBarb} onChange={(on) => set(area.id, { newBarb: on })} />
                        <Toggle label={t('turnedBarb')} checked={area.turnedBarb} onChange={(on) => set(area.id, { turnedBarb: on })}>
                            <NumberField label={t('minPoints')} field="turnedMin" item={area} set={set} />
                        </Toggle>
                        <Toggle label={t('conquests')} checked={area.conquests} onChange={(on) => set(area.id, { conquests: on })} />
                        <Toggle label={t('pointDrop')} checked={area.pointDrop} onChange={(on) => set(area.id, { pointDrop: on })}>
                            <NumberField label={t('minPoints')} field="dropMin" item={area} set={set} />
                        </Toggle>
                    </div>
                </>
            )}
        </Card>
    );
};

/** İki tarafın karşılaştırması. Günlük gönderim saati günlük raporla ortaktır. */
export const WarReports = ({ value, onChange, worldUrl, dailyTime, onDailyTime, timeZone }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'notificationSettings.war' });
    const { add, remove, set } = editor(onChange);
    const [missing, setMissing] = useState({});

    /** Yazılan adları dünyada arar: bulunanı resmî yazımıyla değiştirir, bulunamayanı söyler. */
    const checkNames = async (war, side) => {
        const names = splitNames(war[side]);
        const url = cleanWorldUrl(worldUrl);
        if (!names.length || !extractWorldId(url)) return;
        try {
            const { ally, player } = await fetchWorldData(url);
            const found = names.map((n) => findAllyByTag(ally, n)?.tag || findPlayerByName(player, n)?.name);
            setMissing((prev) => ({ ...prev, [war.id + side]: names.filter((_, i) => !found[i]) }));
            const official = names.map((n, i) => found[i] || n).join(', ');
            onChange((list) => list.map((w) => (w.id === war.id && w[side] === war[side] ? { ...w, [side]: official } : w)));
        } catch {
            /* dünya verisi alınamadı: adları bot denetler */
        }
    };

    return (
        <Card title={t('title')} desc={t('desc')} items={value} max={MAX_WARS}
            addLabel={t('add')} onAdd={() => add(newWar())} onRemove={remove}>
            {(war) => (
                <>
                    <div className="watch-fields watch-sides">
                        {['a', 'b'].map((side) => (
                            <label key={side} className="watch-field">
                                <span>{t(side === 'a' ? 'sideA' : 'sideB')}</span>
                                <input type="text" className="twcu-input" value={war[side]}
                                    onChange={(e) => set(war.id, { [side]: e.target.value })}
                                    onBlur={() => checkNames(war, side)} />
                                {missing[war.id + side]?.length > 0 && (
                                    <small className="watch-error">{t('notFound', { names: missing[war.id + side].join(', ') })}</small>
                                )}
                            </label>
                        ))}
                    </div>
                    <div className="watch-toggles">
                        <Toggle label={t('daily')} checked={war.daily} onChange={(on) => set(war.id, { daily: on })}>
                            <span className="watch-time">
                                <input type="time" className="twcu-input" aria-label={t('daily')} value={dailyTime}
                                    onChange={(e) => onDailyTime(e.target.value || '00:00')} />
                                <small>{timeZone}</small>
                            </span>
                        </Toggle>
                        <Toggle label={t('hourly')} checked={war.hourly} onChange={(on) => set(war.id, { hourly: on })} />
                    </div>
                </>
            )}
        </Card>
    );
};
