import React, { useEffect, useMemo, useRef, useState } from 'react';
import './LineChart.css';

const HEIGHT = 300;
const TOP = 12;
const BOTTOM = 30;
const LABEL_WIDTH = 104;    // çizgi sonundaki adlara ayrılan yer

/** İki kayıt arasında değer değişmez: t anındaki değer, ondan önceki son kaydınkidir. */
export const valueAt = (points, t) => {
    let low = 0;
    let high = points.length - 1;
    let value = null;
    while (low <= high) {
        const mid = (low + high) >> 1;
        if (points[mid][0] <= t) {
            value = points[mid][1];
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return value;
};

const niceTicks = (min, max) => {
    const raw = Math.max(max - min, 4) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw));
    const ticks = [Math.floor(min / step) * step];
    while (ticks.length < 2 || ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
    return ticks;
};

/** Üst üste binmesin diye çizgi sonundaki adları en az 15 px aralıkla dizer. */
const spreadLabels = (labels) => {
    const sorted = [...labels].sort((a, b) => a.y - b.y);
    sorted.forEach((label, i) => { if (i) label.y = Math.max(label.y, sorted[i - 1].y + 15); });
    const overflow = sorted.length ? sorted[sorted.length - 1].y - (HEIGHT - BOTTOM) : 0;
    if (overflow > 0) sorted.forEach((label) => { label.y -= overflow; });
    return sorted;
};

/**
 * Basamaklı çizgi grafik.
 * series: [{ key, name, color, points: [[ts, değer]] }] — ts saniye, zamana göre sıralı.
 * format: utils/format.js createFormat() sonucu.
 */
const LineChart = ({ series, from, to, format, label }) => {
    const box = useRef(null);
    const [width, setWidth] = useState(0);
    const [active, setActive] = useState(null);     // times içindeki sıra

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        observer.observe(box.current);
        return () => observer.disconnect();
    }, []);

    const { lines, times, ticks } = useMemo(() => {
        const shown = series.map((s) => {
            const first = valueAt(s.points, from);
            const inside = s.points.filter(([ts]) => ts > from && ts <= to);
            return { ...s, points: first === null ? inside : [[from, first], ...inside] };
        }).filter((s) => s.points.length);
        const values = shown.flatMap((s) => s.points.map(([, v]) => v));
        return {
            lines: shown,
            times: [...new Set([...shown.flatMap((s) => s.points.map(([ts]) => ts)), to])].sort((a, b) => a - b),
            ticks: values.length ? niceTicks(Math.min(...values), Math.max(...values)) : [0, 1],
        };
    }, [series, from, to]);

    useEffect(() => setActive(null), [times]);

    const compact = ticks.map(format.compact);
    const tickLabels = new Set(compact).size === ticks.length ? compact : ticks.map(format.number);
    const showNames = lines.length > 1 && width >= 560;
    const left = 14 + Math.max(...tickLabels.map((l) => l.length)) * 7;
    const right = width - (showNames ? LABEL_WIDTH : 12);
    const bottom = HEIGHT - BOTTOM;
    const x = (ts) => left + ((right - left) * (ts - from)) / Math.max(1, to - from);
    const y = (v) => bottom - ((bottom - TOP) * (v - ticks[0])) / (ticks[ticks.length - 1] - ticks[0]);

    const path = (points) => points.map(([ts, v], i) => (i ? `H${x(ts).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(ts).toFixed(1)} ${y(v).toFixed(1)}`)).join('')
        + `H${x(to).toFixed(1)}`;
    const last = (s) => s.points[s.points.length - 1][1];
    const names = showNames ? spreadLabels(lines.map((s) => ({ key: s.key, name: s.name, y: y(last(s)) }))) : [];
    const tickCount = width >= 560 ? 5 : 3;
    const xTicks = Array.from({ length: tickCount }, (_, i) => from + ((to - from) * i) / (tickCount - 1));
    const tickTime = to - from < 3 * 86400 ? format.tickHour : format.tickDay;

    const pick = (event) => {
        const px = event.clientX - box.current.getBoundingClientRect().left;
        const ts = from + ((px - left) / Math.max(1, right - left)) * (to - from);
        let best = 0;
        times.forEach((time, i) => { if (Math.abs(time - ts) < Math.abs(times[best] - ts)) best = i; });
        setActive(best);
    };
    const move = (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        setActive((i) => Math.min(times.length - 1, Math.max(0, (i ?? times.length - 1) + step)));
    };

    const at = active === null ? null : times[active];
    return (
        <div className="line-chart" dir="ltr" ref={box}>
            {width > 0 && (
                <svg width={width} height={HEIGHT} role="img" aria-label={label} tabIndex={0}
                    onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)}
                    onKeyDown={move} onBlur={() => setActive(null)}>
                    {ticks.map((v, i) => (
                        <g key={v}>
                            <line className="line-chart-grid" x1={left} x2={right} y1={y(v)} y2={y(v)} />
                            <text className="line-chart-tick" x={left - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">{tickLabels[i]}</text>
                        </g>
                    ))}
                    {xTicks.map((ts, i) => (
                        <text key={ts} className="line-chart-tick" x={x(ts)} y={HEIGHT - 8}
                            textAnchor={i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle'}>{tickTime(ts)}</text>
                    ))}
                    {at !== null && <line className="line-chart-cross" x1={x(at)} x2={x(at)} y1={TOP} y2={bottom} />}
                    {lines.map((s) => <path key={s.key} className="line-chart-line" d={path(s.points)} stroke={s.color} />)}
                    {lines.map((s) => {
                        const value = at === null ? last(s) : valueAt(s.points, at);
                        return value === null ? null
                            : <circle key={s.key} className="line-chart-dot" cx={x(at ?? to)} cy={y(value)} r="5" fill={s.color} />;
                    })}
                    {names.map((n) => (
                        <text key={n.key} className="line-chart-name" x={right + 10} y={n.y} dominantBaseline="middle">
                            {n.name.length > 13 ? `${n.name.slice(0, 12)}…` : n.name}
                        </text>
                    ))}
                </svg>
            )}
            {at !== null && (
                <div className="line-chart-tip" style={x(at) > width / 2 ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
                    <div className="line-chart-tip-time" dir="auto">{format.time(at)}</div>
                    {lines.map((s) => {
                        const value = valueAt(s.points, at);
                        return value === null ? null : (
                            <div key={s.key} className="line-chart-tip-row">
                                <span className="line-chart-key" style={{ background: s.color }} />
                                <strong>{format.number(value)}</strong>
                                <span dir="auto">{s.name}</span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default LineChart;
