import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import storage from '../utils/storage';
import { fetchWorldData, extractWorldId, cleanWorldUrl, decodeTW, bumpStat, fetchRecentConquers, formatDataTime } from '../utils/twApi';
import './MapGenerator.css';

// === 25 ÖZEL RENK PALETİ ===
const PREDEFINED_COLORS = [
    { name: "Black", hex: "#000000" },
    { name: "White", hex: "#ffffff" },
    { name: "Gray", hex: "#808080" },
    { name: "Red", hex: "#ff0000" },
    { name: "Blue", hex: "#0000ff" },
    { name: "Green", hex: "#008000" },
    { name: "Yellow", hex: "#ffff00" },
    { name: "Orange", hex: "#ffa500" },
    { name: "Pink", hex: "#ffc0cb" },
    { name: "Purple", hex: "#800080" },
    { name: "Brown", hex: "#a52a2a" },
    { name: "Turquoise", hex: "#40e0d0" },
    { name: "Navy", hex: "#000080" },
    { name: "Maroon", hex: "#800000" },
    { name: "Beige", hex: "#f5f5dc" },
    { name: "Olive", hex: "#808000" },
    { name: "Mustard", hex: "#ffdb58" },
    { name: "Mint", hex: "#98ff98" },
    { name: "Fuchsia", hex: "#ff00ff" },
    { name: "Gold", hex: "#ffd700" },
    { name: "Silver", hex: "#c0c0c0" },
    { name: "Cream", hex: "#fffdd0" },
    { name: "Teal", hex: "#008080" },
    { name: "Terracotta", hex: "#e2725b" },
    { name: "Lavender", hex: "#e6e6fa" }
];

// === ÖZEL RENK SEÇİCİ BİLEŞENİ ===
const CustomColorPicker = ({ color, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [hexValue, setHexValue] = useState(color);

    useEffect(() => { setHexValue(color); }, [color]);

    const handleHexChange = (e) => {
        const val = e.target.value;
        setHexValue(val);
        // Sadece geçerli bir hex koduysa haritayı güncelle (#fff veya #ffffff)
        if (/^#([0-9A-F]{3}){1,2}$/i.test(val)) {
            onChange(val);
        }
    };

    return (
        <div style={{ position: 'relative', display: 'inline-block', marginRight: '8px' }}>
            {/* Renk Kutucuğu (Tıklanınca Menü Açılır) */}
            <div
                style={{ width: '24px', height: '24px', backgroundColor: color, border: '1px solid #555', cursor: 'pointer', borderRadius: '4px' }}
                onClick={() => setIsOpen(!isOpen)}
                title={hexValue}
            />

            {/* Açılır Menü (Popover) */}
            {isOpen && (
                <>
                    {/* Arka plan tıklamasını yakalayıp menüyü kapatmak için görünmez katman */}
                    <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => setIsOpen(false)} />

                    <div style={{ position: 'absolute', top: '30px', left: '0', zIndex: 100, background: 'var(--surface-3)', border: '1px solid var(--line-2)', padding: '10px', borderRadius: '8px', width: '200px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>

                        {/* Hex Input ve Yerleşik Renk Tekerleği */}
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                            <input
                                type="color"
                                value={color}
                                onChange={e => { setHexValue(e.target.value); onChange(e.target.value); }}
                                style={{ width: '30px', height: '30px', padding: 0, border: 'none', cursor: 'pointer', borderRadius: '4px' }}
                                title="Custom Color"
                            />
                            <input
                                type="text"
                                value={hexValue}
                                onChange={handleHexChange}
                                style={{ flexGrow: 1, background: 'var(--surface-2)', color: '#fff', border: '1px solid #555', borderRadius: '4px', padding: '0 8px', fontSize: '14px', outline: 'none' }}
                            />
                        </div>

                        {/* 25 Renkli Palet Izgarası */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                            {PREDEFINED_COLORS.map(c => (
                                <div
                                    key={c.hex}
                                    title={c.name}
                                    onClick={() => { onChange(c.hex); setIsOpen(false); }}
                                    style={{
                                        width: '100%',
                                        aspectRatio: '1',
                                        backgroundColor: c.hex,
                                        cursor: 'pointer',
                                        borderRadius: '4px',
                                        border: '1px solid rgba(255,255,255,0.15)',
                                        transition: 'transform 0.1s'
                                    }}
                                    onMouseEnter={e => e.target.style.transform = 'scale(1.1)'}
                                    onMouseLeave={e => e.target.style.transform = 'scale(1)'}
                                />
                            ))}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

const getRandomColor = () => '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');

const hslToHex = (h, s, l) => {
    l /= 100;
    const a = s * Math.min(l, 1 - l) / 100;
    const f = n => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
};


// Fetih yıldızı: beyaz kenarlı = oyuncudan, küçük = barbardan
const drawStar = (ctx, x, y, r, fill, stroke, lineWidth) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const b = i % 2 === 0 ? r : r * 0.45;
        ctx.lineTo(x + b * Math.sin(i * Math.PI / 5), y - b * Math.cos(i * Math.PI / 5));
    }
    ctx.closePath();
    ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke();
    ctx.fillStyle = fill; ctx.fill();
};

const MapGenerator = () => {
    const { t } = useTranslation();

    const [worldUrl, setWorldUrl] = useState(() => storage.get("mg_world_url", "https://ptc1.tribalwars.com.pt/"));
    const [status, setStatus] = useState("");

    const [settings, setSettings] = useState({
        zoom: 100, centerX: 500, centerY: 500, markersOnly: false, showAbandons: true,
        largerMarkers: false, bgColor: '#000000', dullBg: false, showGrid: true, showContinentNums: true,
        conquerHours: 0
    });
    const [legend, setLegend] = useState([]);
    const [mapNote, setMapNote] = useState("");
    const [mapReady, setMapReady] = useState(false);

    const [tribes, setTribes] = useState([]);
    const [tribeSearch, setTribeSearch] = useState("");

    const [players, setPlayers] = useState([]);
    const [playerSearchText, setPlayerSearchText] = useState("");
    const [playerSuggestions, setPlayerSuggestions] = useState([]);

    const mapData = useRef({ villages: [], playersDb: {}, tribesDb: {}, sortedPlayers: [] });
    const canvasRef = useRef(null);

    useEffect(() => { storage.set("mg_world_url", worldUrl); }, [worldUrl]);

    const handleFetchData = async () => {
        const cleanUrl = cleanWorldUrl(worldUrl);
        if (!extractWorldId(cleanUrl)) return alert(t('mapGenerator.status.noUrl'));

        setStatus(t('mapGenerator.status.fetching'));
        try {
            // Merkezî veri katmanı (ortak önbellek — diğer sayfalarla paylaşılır)
            const { ally: allyRows, player: playerRows, village: villageRows, dataAt } =
                await fetchWorldData(cleanUrl, { villages: true });

            if (!villageRows || villageRows.length === 0) {
                throw new Error('WORLD_EMPTY');
            }

            const tribesDb = {};
            const parsedTribes = [];

            // Klan Formatı: id(0), name(1), tag(2), members(3), villages(4), points(5), all_points(6), rank(7)
            allyRows.forEach(item => {
                const id = parseInt(item[0]);
                const points = parseInt(item[5]) || 0;
                const rank = parseInt(item[7]) || 9999;

                const tribeObj = {
                    id,
                    name: decodeTW(item[1]),
                    tag: decodeTW(item[2]),
                    points,
                    rank
                };
                tribesDb[id] = tribeObj;
                parsedTribes.push({ ...tribeObj, checked: false });
            });

            parsedTribes.sort((a, b) => b.points - a.points);

            const playersDb = {};
            const parsedPlayers = [];

            // Oyuncu Formatı: id(0), name(1), ally_id(2), villages(3), points(4), rank(5)
            playerRows.forEach(item => {
                const id = parseInt(item[0]);
                const points = parseInt(item[4]) || 0;
                const playerObj = {
                    id,
                    name: decodeTW(item[1]),
                    tribeId: parseInt(item[2]),
                    points
                };
                playersDb[id] = playerObj;
                parsedPlayers.push(playerObj);
            });

            parsedPlayers.sort((a, b) => b.points - a.points);
            mapData.current.sortedPlayers = parsedPlayers;

            const villages = [];
            const tribeCenters = {};

            // Köy Formatı: id(0), name(1), x(2), y(3), player_id(4), points(5), rank(6)
            villageRows.forEach(item => {
                const x = parseInt(item[2]);
                const y = parseInt(item[3]);
                const pid = parseInt(item[4]);

                villages.push({ id: String(item[0]), x, y, pid });

                if (pid !== 0 && playersDb[pid]) {
                    const tid = playersDb[pid].tribeId;
                    if (tid !== 0) { // Klanı olmayanları merkeze katma
                        if (!tribeCenters[tid]) tribeCenters[tid] = { sumX: 0, sumY: 0, count: 0 };
                        tribeCenters[tid].sumX += x;
                        tribeCenters[tid].sumY += y;
                        tribeCenters[tid].count += 1;
                    }
                }
            });

            parsedTribes.forEach(tObj => {
                let cx = 500, cy = 500;
                if (tribeCenters[tObj.id] && tribeCenters[tObj.id].count > 0) {
                    cx = tribeCenters[tObj.id].sumX / tribeCenters[tObj.id].count;
                    cy = tribeCenters[tObj.id].sumY / tribeCenters[tObj.id].count;
                }
                tObj.angle = Math.atan2(cy - 500, cx - 500);
            });

            const angleSorted = [...parsedTribes].sort((a, b) => a.angle - b.angle);
            angleSorted.forEach((tObj, index) => { tObj.color = hslToHex((index * 137.508) % 360, 85, 55); });
            parsedTribes.sort((a, b) => b.points - a.points);

            setTribes(parsedTribes);
            mapData.current.villages = villages;
            mapData.current.playersDb = playersDb;
            mapData.current.tribesDb = tribesDb;

            setStatus(`${t('mapGenerator.status.success')} · ${formatDataTime(dataAt)}`);
        } catch (error) {
            const msg =
                error.message === 'INVALID_WORLD_URL' ? t('common.invalidWorldUrl')
                : error.message === 'WORLD_EMPTY' ? t('common.worldEmpty')
                : error.message;
            setStatus(t('mapGenerator.status.error').replace('{{msg}}', msg));
        }
    };

    const handlePlayerSearchText = (e) => {
        const value = e.target.value;
        setPlayerSearchText(value);

        if (value.length > 1) {
            const searchLower = value.toLocaleLowerCase('tr-TR');
            const results = mapData.current.sortedPlayers
                .filter(p => p.name.toLocaleLowerCase('tr-TR').includes(searchLower))
                .slice(0, 8);
            setPlayerSuggestions(results);
        } else {
            setPlayerSuggestions([]);
        }
    };

    const selectPlayerSuggestion = (player) => {
        if (!players.find(p => p.id === player.id)) {
            setPlayers([{ ...player, color: getRandomColor() }, ...players]);
        }
        setPlayerSearchText("");
        setPlayerSuggestions([]);
    };

    const selectTopPlayers = (count) => {
        const top = mapData.current.sortedPlayers.slice(0, count);
        const newPlayers = top.map((p, index) => ({
            ...p,
            color: hslToHex((index * 137.508) % 360, 85, 65)
        }));
        setPlayers(newPlayers);
    };

    const removePlayer = (id) => setPlayers(players.filter(p => p.id !== id));
    const updatePlayerColor = (id, color) => setPlayers(players.map(p => p.id === id ? { ...p, color } : p));

    const updateTribe = (id, field, value) => setTribes(tribes.map(t => t.id === id ? { ...t, [field]: value } : t));
    const removeTribe = (id) => setTribes(tribes.filter(t => t.id !== id));
    const handleSelectAllTribes = (status) => setTribes(tribes.map(t => ({ ...t, checked: status })));

    const handleSelectTop25Tribes = () => {
        const top25Ids = [...tribes]
            .sort((a, b) => b.points - a.points)
            .slice(0, 25)
            .map(t => t.id);

        setTribes(tribes.map(t => ({
            ...t,
            checked: top25Ids.includes(t.id)
        })));
    };

    const filteredTribes = tribes.filter(t => {
        const searchLower = tribeSearch.toLocaleLowerCase('tr-TR');
        return t.name.toLocaleLowerCase('tr-TR').includes(searchLower) || t.tag.toLocaleLowerCase('tr-TR').includes(searchLower);
    });

    const generateMap = async () => {
        bumpStat('maps');
        const worldId = extractWorldId(cleanWorldUrl(worldUrl));
        let conquers = [];
        setMapNote("");
        if (settings.conquerHours && worldId) {
            try {
                conquers = await fetchRecentConquers(worldId, settings.conquerHours);
                if (!conquers) { conquers = []; setMapNote(t('mapGenerator.conquers.notTracked')); }
                else if (!conquers.length) setMapNote(t('mapGenerator.conquers.none'));
            } catch {
                setMapNote(t('mapGenerator.conquers.error'));
            }
        }

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const { villages, playersDb, tribesDb } = mapData.current;
        const { zoom, centerX, centerY, bgColor, showGrid, showContinentNums, showAbandons, largerMarkers, dullBg, markersOnly } = settings;

        const width = canvas.width; const height = canvas.height;
        ctx.fillStyle = bgColor; ctx.fillRect(0, 0, width, height);

        const scale = zoom / 100;
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(scale, scale);
        ctx.translate(-centerX, -centerY);

        if (showGrid) {
            ctx.strokeStyle = "rgba(255, 255, 255, 0.2)"; ctx.lineWidth = 1 / scale;
            for (let i = 0; i <= 1000; i += 100) {
                ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1000); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1000, i); ctx.stroke();
            }
        }
        if (showContinentNums) {
            ctx.fillStyle = "rgba(255, 255, 255, 0.4)"; ctx.font = `${20 / scale}px Arial`;
            for (let x = 0; x < 1000; x += 100) {
                for (let y = 0; y < 1000; y += 100) {
                    ctx.fillText(`K${Math.floor(y / 100) * 10 + Math.floor(x / 100)}`, x + 5, y + (25 / scale));
                }
            }
        }

        const playerColors = {};
        players.forEach(p => { if (p.name) playerColors[p.name.toLocaleLowerCase('tr-TR')] = p.color; });

        const tribeColors = {};
        const tribeTags = {};
        tribes.forEach(tObj => {
            if (tObj.checked) { tribeColors[tObj.id] = tObj.color; tribeTags[tObj.id] = tObj.tag; }
        });

        const markerSize = largerMarkers ? 3.5 / scale : 2 / scale;
        const tribeCentersMap = {};
        const playerCentersMap = {};

        villages.forEach(v => {
            let color = null;
            if (v.pid === 0) {
                if (showAbandons) color = "#aaaaaa";
            } else {
                const player = playersDb[v.pid];
                if (player) {
                    const pNameLower = player.name.toLocaleLowerCase('tr-TR');

                    if (playerColors[pNameLower]) {
                        color = playerColors[pNameLower];
                        if (!playerCentersMap[pNameLower]) playerCentersMap[pNameLower] = { x: 0, y: 0, count: 0, name: player.name, color: color };
                        playerCentersMap[pNameLower].x += v.x;
                        playerCentersMap[pNameLower].y += v.y;
                        playerCentersMap[pNameLower].count += 1;
                    }
                    else if (tribeColors[player.tribeId]) {
                        color = tribeColors[player.tribeId];
                        if (!tribeCentersMap[player.tribeId]) tribeCentersMap[player.tribeId] = { x: 0, y: 0, count: 0, tag: tribeTags[player.tribeId], color: color };
                        tribeCentersMap[player.tribeId].x += v.x;
                        tribeCentersMap[player.tribeId].y += v.y;
                        tribeCentersMap[player.tribeId].count += 1;
                    }
                    else if (!markersOnly) {
                        color = dullBg ? "#444444" : "#880000";
                    }
                }
            }
            if (color) { ctx.fillStyle = color; ctx.fillRect(v.x, v.y, markerSize, markerSize); }
        });

        // Yeni alınan köyler: yalnız işaretli oyuncu / klanlar (hiçbiri seçili değilse hepsi)
        const gained = {};
        if (conquers.length) {
            const villageById = new Map(villages.map(v => [v.id, v]));
            const anySelected = Object.keys(playerColors).length > 0 || Object.keys(tribeColors).length > 0;
            const baseR = conquers.length > 300 ? 5 : conquers.length > 80 ? 7 : 9;
            const stars = [];
            conquers.forEach(c => {
                const v = villageById.get(c.villageId);
                const owner = playersDb[parseInt(c.newId)];
                if (!v || !owner) return;
                const nameKey = owner.name.toLocaleLowerCase('tr-TR');
                const byPlayer = playerColors[nameKey];
                const byTribe = tribeColors[owner.tribeId];
                if (anySelected && !byPlayer && !byTribe) return;
                // Klan içi el değiştirme klanın kazancı değildir
                if (!byPlayer && byTribe && tribesDb[owner.tribeId]?.tag === decodeTW(c.oldTag)) return;
                const key = byPlayer ? `p${nameKey}` : `t${owner.tribeId}`;
                gained[key] = (gained[key] || 0) + 1;
                stars.push({ v, color: byPlayer || byTribe || '#fbbf24', barb: c.oldId === '0' });
            });
            stars.sort((a, b) => Number(b.barb) - Number(a.barb)).forEach(s => {
                const r = (s.barb ? baseR - 2 : baseR) / scale;
                drawStar(ctx, s.v.x + markerSize / 2, s.v.y + markerSize / 2, r, s.color,
                    s.barb ? '#000000' : '#ffffff', (s.barb ? 2 : 3) / scale);
            });
        }

        setLegend([
            ...Object.entries(playerCentersMap).map(([k, p]) => ({ key: `p${k}`, label: p.name, color: p.color, count: p.count })),
            ...Object.entries(tribeCentersMap).map(([k, tc]) => ({ key: `t${k}`, label: `[${tc.tag}]`, color: tc.color, count: tc.count }))
        ].map(l => ({ ...l, gained: gained[l.key] || 0 })).sort((a, b) => b.count - a.count));
        setMapReady(true);

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `bold ${16 / scale}px Arial`;
        ctx.lineWidth = 4 / scale;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.9)";

        const labelsToDraw = [];

        Object.values(tribeCentersMap).forEach(tc => {
            labelsToDraw.push({ text: tc.tag, x: tc.x / tc.count, y: tc.y / tc.count, color: tc.color });
        });
        Object.values(playerCentersMap).forEach(pc => {
            labelsToDraw.push({ text: pc.name, x: pc.x / pc.count, y: pc.y / pc.count, color: pc.color });
        });

        const drawnBoxes = [];

        labelsToDraw.forEach(label => {
            const tWidth = ctx.measureText(label.text).width;
            const tHeight = 16 / scale;

            let lx = label.x;
            let ly = label.y - (14 / scale);

            let box = { x: lx - tWidth / 2 - 2, y: ly - tHeight / 2 - 2, w: tWidth + 4, h: tHeight + 4 };

            let shiftRadius = 0;
            let angle = 0;

            while (drawnBoxes.some(b => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y) && shiftRadius < (150 / scale)) {
                shiftRadius += 4 / scale;
                angle += 0.8;

                lx = label.x + Math.cos(angle) * shiftRadius;
                ly = (label.y - (14 / scale)) + Math.sin(angle) * shiftRadius;
                box = { x: lx - tWidth / 2 - 2, y: ly - tHeight / 2 - 2, w: tWidth + 4, h: tHeight + 4 };
            }

            drawnBoxes.push(box);

            ctx.strokeText(label.text, lx, ly);
            ctx.fillStyle = label.color;
            ctx.fillText(label.text, lx, ly);
        });

        ctx.restore();
    };

    const downloadMap = () => {
        canvasRef.current?.toBlob(blob => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${extractWorldId(cleanWorldUrl(worldUrl)) || 'map'}-${new Date().toISOString().slice(0, 10)}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
    };

    return (
        <div className="map-gen-container">
            <h1 className="map-gen-header">{t('mapGenerator.title')}</h1>

            {/* Sabit 400px girdi dar ekranda taşıyordu; satır artık sarıyor ve
                girdi kalan alanı esneyerek dolduruyor. */}
            <div className="mg-box mg-world-row">
                <label htmlFor="mg-world-url">{t('mapGenerator.worldUrl')}</label>
                <input
                    id="mg-world-url"
                    type="text"
                    className="mg-input mg-world-input"
                    value={worldUrl}
                    onChange={e => setWorldUrl(e.target.value)}
                />
                <button className="mg-btn mg-btn-inline" onClick={handleFetchData}>{t('mapGenerator.fetchBtn')}</button>
                <span className="mg-status">{status}</span>
            </div>

            <div className="map-gen-grid">
                <div>
                    <div className="mg-box">
                        <h3>{t('mapGenerator.settings.title')}</h3>
                        <table className="mg-table">
                            <tbody>
                                <tr>
                                    <td style={{ width: '55%' }}>{t('mapGenerator.settings.zoom')}</td>
                                    <td><input type="number" step="50" className="mg-input mg-input-small" value={settings.zoom} onChange={e => setSettings({ ...settings, zoom: e.target.value })} /> %</td>
                                </tr>
                                <tr>
                                    <td>{t('mapGenerator.settings.center')}</td>
                                    <td>
                                        <input type="number" className="mg-input mg-input-small" value={settings.centerX} onChange={e => setSettings({ ...settings, centerX: e.target.value })} /> |
                                        <input type="number" className="mg-input mg-input-small" value={settings.centerY} onChange={e => setSettings({ ...settings, centerY: e.target.value })} />
                                    </td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-markersOnly">{t('mapGenerator.settings.markersOnly')}</label></td>
                                    <td><input id="mg-markersOnly" type="checkbox" checked={settings.markersOnly} onChange={e => setSettings({ ...settings, markersOnly: e.target.checked })} /></td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-showAbandons">{t('mapGenerator.settings.showAbandons')}</label></td>
                                    <td><input id="mg-showAbandons" type="checkbox" checked={settings.showAbandons} onChange={e => setSettings({ ...settings, showAbandons: e.target.checked })} /></td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-largerMarkers">{t('mapGenerator.settings.largerMarkers')}</label></td>
                                    <td><input id="mg-largerMarkers" type="checkbox" checked={settings.largerMarkers} onChange={e => setSettings({ ...settings, largerMarkers: e.target.checked })} /></td>
                                </tr>
                                <tr><td>{t('mapGenerator.settings.bgColor')}</td><td>
                                    <CustomColorPicker color={settings.bgColor} onChange={newColor => setSettings({ ...settings, bgColor: newColor })} />
                                </td></tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-dullBg">{t('mapGenerator.settings.dullBg')}</label></td>
                                    <td><input id="mg-dullBg" type="checkbox" checked={settings.dullBg} onChange={e => setSettings({ ...settings, dullBg: e.target.checked })} /></td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-showGrid">{t('mapGenerator.settings.showGrid')}</label></td>
                                    <td><input id="mg-showGrid" type="checkbox" checked={settings.showGrid} onChange={e => setSettings({ ...settings, showGrid: e.target.checked })} /></td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-showContinentNums">{t('mapGenerator.settings.showContinentNums')}</label></td>
                                    <td><input id="mg-showContinentNums" type="checkbox" checked={settings.showContinentNums} onChange={e => setSettings({ ...settings, showContinentNums: e.target.checked })} /></td>
                                </tr>
                                <tr>
                                    <td><label className="mg-check-label" htmlFor="mg-conquers">{t('mapGenerator.conquers.label')}</label></td>
                                    <td>
                                        <select id="mg-conquers" className="mg-input" value={settings.conquerHours} onChange={e => setSettings({ ...settings, conquerHours: Number(e.target.value) })}>
                                            <option value={0}>{t('mapGenerator.conquers.off')}</option>
                                            <option value={24}>{t('mapGenerator.conquers.day')}</option>
                                            <option value={168}>{t('mapGenerator.conquers.week')}</option>
                                        </select>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <div className="mg-box">
                        <h3>{t('mapGenerator.players.title')}</h3>

                        <div style={{ position: 'relative', marginBottom: '10px' }}>
                            <input
                                type="text" className="mg-input"
                                placeholder={t('mapGenerator.players.searchPlaceholder')}
                                value={playerSearchText}
                                onChange={handlePlayerSearchText}
                                onFocus={(e) => handlePlayerSearchText(e)}
                                onBlur={() => setTimeout(() => setPlayerSuggestions([]), 200)}
                            />
                            {playerSuggestions.length > 0 && (
                                <ul className="autocomplete-list">
                                    {playerSuggestions.map(sug => (
                                        <li key={sug.id} onMouseDown={() => selectPlayerSuggestion(sug)}>
                                            {sug.name} <span style={{ color: 'var(--text-3)', fontSize: '11px' }}>({sug.points.toLocaleString()} {t('mapGenerator.players.points')})</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <div className="tribe-controls">
                            <button className="mg-btn" onClick={() => selectTopPlayers(25)}>{t('mapGenerator.players.selectTop25')}</button>
                            <button className="mg-btn" onClick={() => selectTopPlayers(50)}>{t('mapGenerator.players.selectTop50')}</button>
                            <button className="mg-btn" onClick={() => setPlayers([])} style={{ gridColumn: '1 / 3' }}>{t('mapGenerator.players.clearSelection')}</button>
                        </div>

                        <div className="tribe-list" style={{ marginTop: '10px' }}>
                            {players.length === 0 ? <div style={{ padding: '5px', color: 'var(--text-2)', fontSize: '12px' }}>{t('mapGenerator.players.noPlayers')}</div> : null}
                            {players.map((p, index) => (
                                <div key={p.id} className="tribe-item" style={{ display: 'flex', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--text-3)', width: '25px' }}>{index + 1}.</span>
                                    <CustomColorPicker color={p.color} onChange={(newColor) => updatePlayerColor(p.id, newColor)} />

                                    <span style={{ flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.name}>
                                        {p.name}
                                    </span>
                                    <button className="mg-btn-danger" onClick={() => removePlayer(p.id)}>{t('mapGenerator.players.deleteBtn')}</button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mg-box">
                        <h3>{t('mapGenerator.tribes.title')}</h3>

                        <input type="text" className="mg-input" placeholder={t('mapGenerator.tribes.searchPlaceholder')} value={tribeSearch} onChange={e => setTribeSearch(e.target.value)} style={{ marginBottom: '10px' }} />

                        <div className="tribe-controls">
                            <button className="mg-btn" onClick={() => handleSelectAllTribes(true)}>{t('mapGenerator.tribes.selectAll')}</button>
                            <button className="mg-btn" onClick={() => handleSelectAllTribes(false)}>{t('mapGenerator.tribes.clearSelection')}</button>
                            <button className="mg-btn" onClick={handleSelectTop25Tribes} style={{ gridColumn: '1 / 3' }}>{t('mapGenerator.tribes.selectTop25')}</button>
                        </div>

                        <div className="tribe-list">
                            {tribes.length === 0 ? <div style={{ padding: '10px', color: 'var(--text-2)' }}>{t('mapGenerator.tribes.noData')}</div> : null}
                            {filteredTribes.map((tObj, index) => (
                                <div key={tObj.id} className="tribe-item" style={{ display: 'flex', alignItems: 'center' }}>
                                    <span style={{ color: 'var(--text-3)', width: '25px' }}>{index + 1}.</span>
                                    <input type="checkbox" checked={tObj.checked} onChange={e => updateTribe(tObj.id, 'checked', e.target.checked)} style={{ marginRight: '8px' }} />

                                    <CustomColorPicker color={tObj.color} onChange={(newColor) => updateTribe(tObj.id, 'color', newColor)} />

                                    <span className="tribe-tag">[{tObj.tag}]</span>
                                    <span style={{ flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tObj.name}>{tObj.name}</span>
                                    <button className="mg-btn-danger" onClick={() => removeTribe(tObj.id)}>{t('mapGenerator.tribes.deleteBtn')}</button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <button className="mg-btn" onClick={generateMap} style={{ height: '50px', fontSize: '16px' }}>{t('mapGenerator.generateBtn')}</button>
                </div>

                <div>
                    <div className="mg-canvas-container">
                        <canvas ref={canvasRef} width="1000" height="1000" style={{ maxWidth: '100%', height: 'auto', display: 'block' }}></canvas>
                    </div>
                    {mapNote && <p className="mg-note">{mapNote}</p>}
                    {mapReady && (
                        <button className="mg-btn mg-btn-inline" onClick={downloadMap} style={{ marginTop: '10px' }}>{t('mapGenerator.downloadBtn')}</button>
                    )}
                    {legend.length > 0 && (
                        <ul className="mg-legend">
                            {legend.map(l => (
                                <li key={l.key}>
                                    <span className="mg-legend-dot" style={{ backgroundColor: l.color }}></span>
                                    <span className="mg-legend-name" title={l.label}>{l.label}</span>
                                    <span>{l.count}</span>
                                    {l.gained > 0 && <span className="mg-legend-gain">★ +{l.gained}</span>}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MapGenerator;