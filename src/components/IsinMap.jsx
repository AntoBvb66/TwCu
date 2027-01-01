import React, { useEffect, useMemo, useRef, useState } from 'react';
import { continent } from '../utils/isinMap';

// Canlı harita tuvali: köyler, ışın okları, son değişiklikler. Yakınlaştırma ve sürükleme tuvalin içindedir.

const HEIGHT = 620;
const INK = { bg: '#0b0a0c', grid: '#34343f', label: '#8b8b98', barb: '#33333c', player: '#8b8b98', beam: '#fde100', event: '#ffffff' };

const arrow = (ctx, x1, y1, x2, y2, head) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - head * Math.cos(angle - 0.4), y2 - head * Math.sin(angle - 0.4));
    ctx.lineTo(x2 - head * Math.cos(angle + 0.4), y2 - head * Math.sin(angle + 0.4));
    ctx.fill();
};

/** İçerik + kenar payı tuvale sığacak görünüm */
const fitTo = (points, width) => {
    if (!points.length) return { cx: 500, cy: 500, scale: width / 1000 };
    let [x0, x1, y0, y1] = [1000, 0, 1000, 0];
    points.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    return { cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, scale: Math.min(12, width / (x1 - x0 + 24), HEIGHT / (y1 - y0 + 24)) };
};

/**
 * villages: Map(köy → [x, y, sahip]) ya da null · colorOf(sahip) → renk ya da null · describe(köy, [x, y, sahip]) → satırlar
 * marks type 'pick': seçilen köyün çevresine kendi renginde halka (color)
 * beams: ışın olayları · marks: [{ x, y, type: 'conq' | 'new' }] · fitKey değişince harita yeniden sığdırılır
 */
const IsinMap = ({ villages, beams, marks, colorOf, describe, describeBeam, selected, fitKey, t }) => {
    const box = useRef(null);
    const canvas = useRef(null);
    const drag = useRef(null);
    const [width, setWidth] = useState(0);
    const [view, setView] = useState(null);
    const [tip, setTip] = useState(null);

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        observer.observe(box.current);
        return () => observer.disconnect();
    }, []);

    const points = useMemo(() => [
        ...(villages ? villages.values() : []), ...beams.flatMap((o) => [[o.x1, o.y1], [o.x2, o.y2]]),
    ], [villages, beams]);
    const latest = useRef(points);
    latest.current = points;
    const fit = () => setView(fitTo(latest.current, width));
    useEffect(() => { if (width) setView(fitTo(latest.current, width)); }, [width, fitKey]);

    useEffect(() => {
        if (!view || !width) return;
        const ratio = window.devicePixelRatio || 1;
        const el = canvas.current;
        el.width = width * ratio;
        el.height = HEIGHT * ratio;
        const ctx = el.getContext('2d');
        ctx.scale(ratio, ratio);
        ctx.fillStyle = INK.bg;
        ctx.fillRect(0, 0, width, HEIGHT);
        const { cx, cy, scale } = view;
        const px = (x) => (x - cx) * scale + width / 2;
        const py = (y) => (y - cy) * scale + HEIGHT / 2;

        ctx.strokeStyle = INK.grid;
        ctx.lineWidth = 1;
        for (let i = 0; i <= 1000; i += 100) {
            ctx.beginPath();
            ctx.moveTo(px(i), py(0)); ctx.lineTo(px(i), py(1000));
            ctx.moveTo(px(0), py(i)); ctx.lineTo(px(1000), py(i));
            ctx.stroke();
        }

        if (villages) {
            const size = Math.max(1, scale * 0.85);
            const layers = new Map([[INK.barb, []], [INK.player, []]]);     // renkli klanlar en üstte
            for (const v of villages.values()) {
                const color = v[2] ? colorOf(v[2]) || INK.player : INK.barb;
                if (!layers.has(color)) layers.set(color, []);
                layers.get(color).push(v);
            }
            layers.forEach((list, color) => {
                ctx.fillStyle = color;
                list.forEach(([x, y]) => ctx.fillRect(px(x), py(y), size, size));
            });
        }

        ctx.font = '600 13px "Segoe UI", sans-serif';
        ctx.fillStyle = INK.label;
        for (let y = 0; y < 1000; y += 100) for (let x = 0; x < 1000; x += 100) ctx.fillText(`K${continent(x, y)}`, px(x) + 6, py(y) + 17);

        marks.forEach(({ x, y, type, color }) => {
            const [a, b] = [px(x + 0.5), py(y + 0.5)];
            ctx.strokeStyle = ctx.fillStyle = color || INK.event;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            if (type === 'pick') { ctx.arc(a, b, Math.max(6, scale + 2), 0, Math.PI * 2); ctx.stroke(); }
            else if (type === 'conq') { ctx.arc(a, b, Math.max(4, scale), 0, Math.PI * 2); ctx.stroke(); }
            else { ctx.moveTo(a - 4, b); ctx.lineTo(a + 4, b); ctx.moveTo(a, b - 4); ctx.lineTo(a, b + 4); ctx.stroke(); }
        });

        const draw = (o, strong) => {
            ctx.strokeStyle = ctx.fillStyle = INK.beam;
            ctx.globalAlpha = strong ? 1 : selected ? 0.25 : 0.8;
            ctx.lineWidth = strong ? 3 : 1.5;
            const [x1, y1, x2, y2] = [px(o.x1 + 0.5), py(o.y1 + 0.5), px(o.x2 + 0.5), py(o.y2 + 0.5)];
            ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.stroke();
            arrow(ctx, x1, y1, x2, y2, strong ? 13 : 9);
            ctx.globalAlpha = 1;
        };
        beams.forEach((o) => { if (o.no !== selected) draw(o, false); });
        beams.forEach((o) => { if (o.no === selected) draw(o, true); });
    }, [view, width, villages, beams, marks, colorOf, selected]);

    const zoom = (factor, mx = width / 2, my = HEIGHT / 2) => setView((v) => {
        const scale = Math.min(30, Math.max(0.3, v.scale * factor));
        const shift = 1 / v.scale - 1 / scale;      // imlecin altındaki yer sabit kalsın
        return { scale, cx: v.cx + (mx - width / 2) * shift, cy: v.cy + (my - HEIGHT / 2) * shift };
    });

    // React tekerlek olayını pasif dinler; sayfa kaymasın diye elle bağlanır
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;
    useEffect(() => {
        const el = canvas.current;
        const wheel = (event) => {
            event.preventDefault();
            zoomRef.current(event.deltaY < 0 ? 1.25 : 0.8, event.offsetX, event.offsetY);
        };
        el.addEventListener('wheel', wheel, { passive: false });
        return () => el.removeEventListener('wheel', wheel);
    }, []);

    const move = (event) => {
        if (!view) return;
        const { left, top } = canvas.current.getBoundingClientRect();
        const [mx, my] = [event.clientX - left, event.clientY - top];
        if (drag.current) {
            const { x, y, cx, cy } = drag.current;
            setView((v) => ({ ...v, cx: cx - (mx - x) / v.scale, cy: cy - (my - y) / v.scale }));
            return;
        }
        const x = (mx - width / 2) / view.scale + view.cx;
        const y = (my - HEIGHT / 2) / view.scale + view.cy;
        const reach = Math.max(0.8, 7 / view.scale);
        const near = (a, b) => Math.hypot(a + 0.5 - x, b + 0.5 - y) <= reach;
        const beam = beams.find((o) => near(o.x2, o.y2) || near(o.x1, o.y1));
        let best = null;
        if (!beam && villages) {
            let gap = reach;
            villages.forEach((v, id) => {
                const d = Math.hypot(v[0] + 0.5 - x, v[1] + 0.5 - y);
                if (d <= gap) { gap = d; best = [id, v]; }
            });
        }
        const lines = beam ? describeBeam(beam) : best && describe(...best);
        setTip(lines ? { mx, my, lines } : null);
    };

    return (
        <div className="it-map" ref={box} dir="ltr">
            <canvas ref={canvas} style={{ width: '100%', height: HEIGHT }} role="img" aria-label={t('t_map')}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    drag.current = { x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY, cx: view.cx, cy: view.cy };
                    setTip(null);
                }}
                onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
                onPointerMove={move} onPointerLeave={() => setTip(null)} />
            <div className="it-map-buttons">
                <button type="button" onClick={() => zoom(1.5)} aria-label={t('zoomIn')} title={t('zoomIn')}>+</button>
                <button type="button" onClick={() => zoom(1 / 1.5)} aria-label={t('zoomOut')} title={t('zoomOut')}>−</button>
                <button type="button" onClick={fit}>{t('fit')}</button>
            </div>
            {tip && (
                <div className="it-tip" style={{ top: Math.min(tip.my + 14, HEIGHT - 90), ...(tip.mx > width / 2 ? { right: width - tip.mx + 14 } : { left: tip.mx + 14 }) }}>
                    {tip.lines.map((line, i) => <div key={i}>{line}</div>)}
                </div>
            )}
        </div>
    );
};

export default IsinMap;
