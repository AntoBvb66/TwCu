// NotificationSettings.jsx

import React, { useEffect, useRef, useState } from 'react';
import { doc, setDoc, deleteDoc, arrayUnion, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useTranslation } from 'react-i18next'; // i18n import edildi
import storage from '../utils/storage';
import { fetchWorldData, extractWorldId, cleanWorldUrl, cleanString } from '../utils/twApi';
import { findIncomplete, watchPayload } from '../utils/watchSettings';
import { intlLocale } from '../utils/format';
import { AreaWatch, WarReports } from '../components/WatchCards';
import PrivateEntry from '../components/PrivateEntry';
import './NotificationSettings.css';

const IconGains = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </svg>
);

const IconLosses = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="2 7 10.5 15.5 15.5 10.5 22 17" />
    <polyline points="8 17 2 17 2 11" />
  </svg>
);

const IconTribeLog = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconBarbarian = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2L5 5v6c0 5 3.5 8 7 11 3.5-3 7-6 7-11V5L12 2z" />
    <circle cx="9" cy="10" r="1" fill="currentColor" />
    <circle cx="15" cy="10" r="1" fill="currentColor" />
    <path d="M9 14c1.5 1 4.5 1 6 0" />
    <path d="M5 5c-1-1-2-1-3 0" />
    <path d="M19 5c1-1 2-1 3 0" />
  </svg>
);

const IconSelf = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 14h5a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h5" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const IconInternal = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);

const IconTrash = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

const IconEye = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const IconEyeOff = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const IconCheckAll = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="7 13 12 18 22 8" />
    <polyline points="2 13 7 18 12 13" />
  </svg>
);

const IconChevronDown = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const IconChevronUp = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="18 15 12 9 6 15" />
  </svg>
);

const IconPlus = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const IconInfo = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </svg>
);

const IconMap = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="1 6 8 3 16 6 23 3 23 18 16 21 8 18 1 21 1 6" />
    <line x1="8" y1="3" x2="8" y2="18" />
    <line x1="16" y1="6" x2="16" y2="21" />
  </svg>
);

const IconImage = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '22px', height: '22px' }}>
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

const IconText = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '22px', height: '22px' }}>
    <line x1="4" y1="6" x2="20" y2="6" />
    <line x1="4" y1="12" x2="14" y2="12" />
    <line x1="4" y1="18" x2="18" y2="18" />
  </svg>
);


const initialFilters = {
  gains: false,
  losses: false,
  barbarian: false,
  selfConquer: false,
  internal: false,
  tribeLog: false,
  // Saldırı / savunma / destek artışı (klanda bütün üyeler)
  killAtt: false,
  killDef: false,
  killSup: false,
  pointDrop: false
};

// Periyodik özetler isteğe bağlı: kişi açmazsa bot hiçbir özet göndermez
const defaultPeriodicReports = {
  hourlyReport: false,
  dailyReport: false,
  weeklyReport: false,
  dailyGrowth: true,    // günlük rapora takip edilenlerin puan / saldırı / savunma / destek artışı
  worldOverview: true,
  tribeMap: false,      // ilk 20 klanın haritası (günlük / haftalık raporla)
  playerMap: false,     // ilk 20 oyuncunun haritası
  mapVideo: false,      // 7 günün hareketli klan haritası (yalnız haftalık raporla)
  dailyTime: '00:00',   // günlük rapor bu saatte gelir, son 24 saati kapsar
  weeklyDay: 0,         // 0 = Pazartesi … 6 = Pazar
  weeklyTime: '00:00'   // haftalık rapor seçilen gün bu saatte gelir, son 7 günü kapsar
};

// Alt sınırlar + sessiz saatler (bot: notification_rules)
const defaultNotificationRules = {
  killAttMin: 0,
  killDefMin: 0,
  killSupMin: 0,
  dropMin: 0,
  dropWallOnly: false,
  quietEnabled: false,
  quietStart: '23:00',
  quietEnd: '07:00',
  quietMode: 'digest',   // digest = biriktir · silent = sessiz gönder · skip = gönderme
  quietLosses: true
};

const killLimitOptions = [0, 100, 500, 1000, 2500, 5000, 10000, 25000];
const limitFields = [
  { key: 'killAttMin', label: 'filters.killAtt', icon: '⚔️', options: killLimitOptions },
  { key: 'killDefMin', label: 'filters.killDef', icon: '🛡️', options: killLimitOptions },
  { key: 'killSupMin', label: 'filters.killSup', icon: '🤝', options: killLimitOptions },
  { key: 'dropMin', label: 'filters.pointDrop', icon: '📉', options: [0, 10, 20, 43, 79, 100, 250, 500] }
];
const quietModes = ['digest', 'silent', 'skip'];

const periodicReportKeys = ['hourlyReport', 'dailyReport', 'weeklyReport', 'dailyGrowth', 'worldOverview', 'tribeMap', 'playerMap', 'mapVideo'];
// Yalnız günlük / haftalık rapora eklenenler
const reportExtraKeys = ['worldOverview', 'tribeMap', 'playerMap'];

const scheduleRowStyle = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', margin: '-4px 0 4px 52px' };

// Bot saatleri bu saat dilimine göre yorumlar
const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  } catch {
    return 'Europe/Istanbul';
  }
};

// Tüm IANA saat dilimleri (eski tarayıcıda kısa liste); seçili olan listede yoksa eklenir
const fallbackTimeZones = [
  'UTC', 'Europe/Istanbul', 'Europe/London', 'Europe/Lisbon', 'Europe/Berlin', 'Europe/Paris',
  'Europe/Amsterdam', 'Europe/Rome', 'Europe/Madrid', 'Europe/Warsaw', 'Europe/Prague', 'Europe/Budapest',
  'Europe/Bucharest', 'Europe/Athens', 'Europe/Kyiv', 'Europe/Moscow', 'Asia/Dubai', 'Asia/Riyadh',
  'Asia/Bangkok', 'America/Sao_Paulo', 'America/New_York', 'America/Chicago', 'America/Los_Angeles'
];

const timeZoneList = (selected) => {
  let list;
  try {
    list = Intl.supportedValuesOf('timeZone');
  } catch {
    list = fallbackTimeZones;
  }
  if (!list.includes('UTC')) list = ['UTC', ...list];
  return selected && !list.includes(selected) ? [selected, ...list] : list;
};

// "Europe/Istanbul (UTC+03:00)" — şu anki fark (yaz saati dahil)
const timeZoneLabel = (tz) => {
  try {
    const part = new Intl.DateTimeFormat('en', { timeZone: tz, timeZoneName: 'longOffset' })
      .formatToParts(new Date()).find(p => p.type === 'timeZoneName');
    const offset = (part?.value || 'GMT').replace('GMT', 'UTC');
    return `${tz.replace(/_/g, ' ')} (${offset === 'UTC' ? 'UTC+00:00' : offset})`;
  } catch {
    return tz;
  }
};

// Pazartesiden başlayarak 7 gün adı (1 Ocak 2024 Pazartesi)
const weekdayNames = (lang) => {
  let fmt;
  try {
    fmt = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', timeZone: 'UTC' });
  } catch {
    fmt = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' });
  }
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))));
};

const languages = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'hr', label: 'Hrvatski' },
  { code: 'cz', label: 'Čeština' },
  { code: 'dk', label: 'Dansk' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'gr', label: 'Ελληνικά' },
  { code: 'hu', label: 'Magyar' },
  { code: 'it', label: 'Italiano' },
  { code: 'no', label: 'Norsk' },
  { code: 'pl', label: 'Polski' },
  { code: 'br', label: 'Português (BR)' },
  { code: 'pt', label: 'Português (PT)' },
  { code: 'ro', label: 'Română' },
  { code: 'ru', label: 'Русский' },
  { code: 'sk', label: 'Slovenčina' },
  { code: 'si', label: 'Slovenščina' },
  { code: 'es', label: 'Español' },
  { code: 'se', label: 'Svenska' },
  { code: 'ch', label: 'Schweizerdeutsch' },
  { code: 'th', label: 'ไทย' },
  { code: 'ua', label: 'Українська' },
  { code: 'ar', label: 'العربية' }
];

const createEmptyConfig = () => ({
  uiId: Date.now() + Math.random(),
  isExpanded: true,
  profileName: '',
  globalSettings: { specialId: '', worldUrl: '', botToken: '', chatId: '', language: 'tr' ,notificationType: 'text'},
  // Hedef Yönetimi
  entities: [],
  newName: '',
  newFilters: { ...initialFilters },

  // Kıta ve Full Takip
  selectedContinents: '',        // "1,2,15" gibi virgülle ayrılmış
  fullTracking: false,

  // Saatlik / günlük / haftalık özet raporları
  periodicReports: { ...defaultPeriodicReports },

  // Alt sınırlar ve sessiz saatler
  notificationRules: { ...defaultNotificationRules },

  // Bölge takibi ve otomatik savaş raporu
  areaWatch: [],
  warReports: []
});

/**
 * whatsapp verilirse aynı form WhatsApp profillerini düzenler: Telegram alanları, Special ID ve Firebase devre dışı,
 * kayıt { title, subtitle, status, initial, save(profiller) } üzerinden VDS'deki bota gider.
 */
const NotificationSettings = ({ whatsapp }) => {
  const { t } = useTranslation('translation', { keyPrefix: 'notificationSettings' });
  // Sayfa dışı (genel) anahtarlar için ön eksiz çevirici
  const { t: tGlobal, i18n } = useTranslation();

  // Filtre tanımlamaları çeviriye erişebilmek için bileşen içine alındı
  const filterDefinitions = {
    gains: { label: t('filters.gains'), icon: <IconGains /> },
    losses: { label: t('filters.losses'), icon: <IconLosses /> },
    barbarian: { label: t('filters.barbarian'), icon: <IconBarbarian /> },
    selfConquer: { label: t('filters.selfConquer'), icon: <IconSelf /> },
    internal: { label: t('filters.internal'), icon: <IconInternal /> },
    tribeLog: { label: t('filters.tribeLog') || "Klan Giriş/Çıkış", icon: <IconTribeLog /> },
    killAtt: { label: t('filters.killAtt'), icon: <span aria-hidden="true">⚔️</span> },
    killDef: { label: t('filters.killDef'), icon: <span aria-hidden="true">🛡️</span> },
    killSup: { label: t('filters.killSup'), icon: <span aria-hidden="true">🤝</span> },
    pointDrop: { label: t('filters.pointDrop'), icon: <span aria-hidden="true">📉</span> }
  };

  // WhatsApp hareketli haritayı oynatmaz
  const reportKeys = periodicReportKeys.filter(key => !whatsapp || key !== 'mapVideo');

  // --- STATE YÖNETİMİ ---
  const [configs, setConfigs] = useState(() => {
    if (whatsapp) return whatsapp.initial.length ? whatsapp.initial : [createEmptyConfig()];
    return storage.get('twcu_configs_multi', [createEmptyConfig()]);
  });

  const [showInfoPanel, setShowInfoPanel] = useState(() => {
    return storage.get('twcu_infoPanel', true);
  });

  const [showSecrets, setShowSecrets] = useState({});

  const [showEntry, setShowEntry] = useState(false);
  const titleTaps = useRef({ count: 0, last: 0 });
  const tapTitle = () => {
    const taps = titleTaps.current;
    const now = Date.now();
    taps.count = now - taps.last < 3000 ? taps.count + 1 : 1;
    taps.last = now;
    if (taps.count === 10) setShowEntry(true);
  };
  
  const [showRemoteDelete, setShowRemoteDelete] = useState(false);
  const [remoteSpecialId, setRemoteSpecialId] = useState("");

  useEffect(() => { if (!whatsapp) storage.set('twcu_configs_multi', configs); }, [configs, whatsapp]);
  useEffect(() => { storage.set('twcu_infoPanel', showInfoPanel); }, [showInfoPanel]);

  // --- YARDIMCI FONKSİYONLAR ---
  const updateConfig = (cIndex, field, subField, value) => {
    setConfigs(prev => prev.map((c, i) => {
      if (i !== cIndex) return c;
      if (subField) return { ...c, [field]: { ...c[field], [subField]: value } };
      return { ...c, [field]: value };
    }));
  };

  // Kart listeleri: change, listeyi alıp yenisini döndürür
  const updateList = (cIndex, field, change) => {
    setConfigs(prev => prev.map((c, i) => i === cIndex ? { ...c, [field]: change(c[field] || []) } : c));
  };

  const toggleSecret = (id) => setShowSecrets(prev => ({ ...prev, [id]: !prev[id] }));
  const toggleAccordion = (cIndex) => { setConfigs(prev => prev.map((c, i) => i === cIndex ? { ...c, isExpanded: !c.isExpanded } : c)); };

  const addNewProfile = () => {
    setConfigs(prev => {
      const collapsedPrev = prev.map(c => ({ ...c, isExpanded: false }));
      return [...collapsedPrev, createEmptyConfig()];
    });
  };

  const removeProfile = async (cIndex) => {
    const configToDelete = configs[cIndex];
    const specialId = configToDelete.globalSettings?.specialId;

    if (window.confirm(t('alerts.confirmDeleteProfile'))) {
      // Silinen hemen bottan da gider; öteki profillerin kaydedilmemiş değişiklikleri bottaki hâliyle bırakılır
      const saved = whatsapp?.initial.filter(c => c.uiId !== configToDelete.uiId);
      if (whatsapp && saved.length < whatsapp.initial.length && !await saveWhatsapp(saved)) return;

      // Eğer kullanıcının daha önceden oluşmuş bir Special ID'si varsa, Firebase'den vur!
      if (specialId && specialId !== "[EMPTY]") {
        try {
          await deleteDoc(doc(db, "users", specialId));
          console.log("Firebase'den kalıcı olarak silindi:", specialId);
        } catch (error) {
          console.error("Firebase'den silerken hata:", error);
          alert(t('alerts.deleteError') || "Veritabanından silinirken bir hata oluştu!");
          return; // Hata olursa ekrandan (state'ten) silme ki kullanıcı sorunu görsün
        }
      }

      // Veritabanından başarıyla silindiyse (veya zaten hiç kaydedilmemiş yeni bir profilse) ekrandan da kaldır
      setConfigs(prev => prev.filter((_, i) => i !== cIndex));
    }
  };

  const saveWhatsapp = (list) => whatsapp.save(list.map(config => ({
    id: String(config.uiId), ekran: config, yuk: generateConfigPayload(config)
  })));

  const generateSpecialId = async (cIndex, currentId) => {
    if (currentId && currentId.length > 0) {
      alert(t('alerts.idExists'));
      return;
    }
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+~|}{[]:;?><,-=";

    let isUnique = false;
    let newId = "";

    // Firebase'de eşsiz bir ID bulana kadar dön
    while (!isUnique) {
      newId = "";
      for (let i = 0; i < 66; i++) {
        newId += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      try {
        // Firebase'e bu ID ile bir kayıt var mı diye soruyoruz
        const docRef = doc(db, "users", newId);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          // Eğer böyle bir doküman yoksa, ID eşsizdir! Döngüden çık.
          isUnique = true;
        } else {
        }
      } catch (error) {
        console.error("ID kontrolü sırasında Firebase hatası:", error);
        alert(t('alerts.idGenerateError'));
        return; // Hata durumunda sonsuz döngüyü engellemek için fonksiyonu durdur.
      }
    }

    // Eşsizliği onaylanan ID'yi state'e kaydet
    updateConfig(cIndex, 'globalSettings', 'specialId', newId);
  };

  const getWorldName = (url) => {
    if (!url) return t('profile.unknownWorld');
    try { return new URL(url).hostname.split('.')[0].toUpperCase(); }
    catch { return t('profile.unknownWorld'); }
  };

  // --- ENTITY (HEDEF) İŞLEMLERİ ---
  const handleSelectAllFilters = (cIndex, currentFilters) => {
    // filterDefinitions objesindeki tüm anahtarları (gains, losses, anlikTakip vb.) alıyoruz
    const allKeys = Object.keys(filterDefinitions);

    // Şu an hepsi seçili mi diye kontrol ediyoruz
    const allSelected = allKeys.every(key => currentFilters[key] === true);

    // Yeni durumu belirliyoruz (hepsi seçiliyse hepsini false, değilse true yap)
    const newF = {};
    allKeys.forEach(key => {
      newF[key] = !allSelected;
    });

    // State'i tüm filtreleri içerecek şekilde güncelliyoruz
    updateConfig(cIndex, 'newFilters', null, newF);
  };
  const handleAddEntity = (cIndex, type, newName, currentFilters, currentEntities) => {
    if (!newName.trim()) { alert(t('alerts.emptyTargetName')); return; }

    let namesArray = newName.split(',').map(n => n.trim()).filter(n => n !== '');
    if (namesArray.length === 0) return;
    namesArray = [...new Set(namesArray)];

    const uniqueNames = namesArray.filter(name => {
      const isDuplicate = currentEntities.some(ent => ent.type === type && ent.name.toLowerCase() === name.toLowerCase());
      return !isDuplicate;
    });

    if (uniqueNames.length === 0) {
      alert(t('alerts.targetExists'));
      return;
    }

    const newEntries = uniqueNames.map((name, index) => ({
      id: Date.now() + index,
      type: type,
      name: name,
      filters: { ...currentFilters }
    }));

    updateConfig(cIndex, 'entities', null, [...newEntries, ...currentEntities]);
    updateConfig(cIndex, 'newName', null, '');
    updateConfig(cIndex, 'newFilters', null, { ...initialFilters });
  };

  const handleToggleEntityFilter = (cIndex, entityId, filterKey, currentEntities) => {
    const updated = currentEntities.map(ent =>
      ent.id === entityId ? { ...ent, filters: { ...ent.filters, [filterKey]: !ent.filters[filterKey] } } : ent
    );
    updateConfig(cIndex, 'entities', null, updated);
  };

  const handleRemoveEntity = (cIndex, entityId, currentEntities) => {
    updateConfig(cIndex, 'entities', null, currentEntities.filter(ent => ent.id !== entityId));
  };

 // === 1. HEDEF DOĞRULAMA VE EKLEME ===
const validateAndAddEntity = async (cIndex, config, type) => {
  const targetName = config.newName?.trim();
  if (!targetName) {
    alert(t('alerts.enterPlayerOrTribe'));
    return;
  }

  const worldUrl = config.globalSettings?.worldUrl || "https://tr1.klanlar.org";
  const cleanUrl = cleanWorldUrl(worldUrl);

  if (!extractWorldId(cleanUrl)) {
    alert(tGlobal('common.invalidWorldUrl'));
    return;
  }

  let allyData = [];
  let playerData = [];

  try {
    // Merkezî veri katmanı: önbellek + ngrok başlığı tek yerde (utils/twApi.js)
    const data = await fetchWorldData(cleanUrl);
    allyData = data.ally;
    playerData = data.player;
  } catch (error) {
    alert(t('alerts.worldDataFetchError'));
    return;
  }

  // Akıllı Arama Mantığı
  const searchTarget = cleanString(targetName);
  let exists = false;
  let officialName = "";

  const targetList = type === 'Player' ? playerData : allyData;

  for (let item of targetList) {
    if (type === 'Player') {
      const rawName = item[1]; 
      if (cleanString(rawName) === searchTarget) {
        exists = true;
        officialName = rawName;
        break;
      }
    } else {
      const rawName = item[1];
      const rawTag = item[2] || "";
      if (cleanString(rawTag) === searchTarget || cleanString(rawName) === searchTarget) {
        exists = true;
        officialName = rawTag;
        break;
      }
    }
  }

  if (!exists) {
    alert(type === 'Player'
      ? t('alerts.playerNotFound', { name: targetName })
      : t('alerts.tribeNotFound', { name: targetName })
    );
    return;
  }

  handleAddEntity(cIndex, type, officialName, config.newFilters, config.entities);
  updateConfig(cIndex, 'newName', null, '');
};

  const handleToggleVisibility = (cIndex, entityId, currentEntities) => {
    const updatedEntities = currentEntities.map(ent =>
      ent.id === entityId ? { ...ent, isHidden: !ent.isHidden } : ent
    );
    // Senin sistemindeki state güncelleme fonksiyonu:
    updateConfig(cIndex, 'entities', null, updatedEntities);
  };

// === 2. ÖZEL HARİTA İSTATİSTİKLERİ DOĞRULAYICI ===
const validateAndAddHighlight = async (cIndex, config) => {
  const targetName = config.newHighlightName?.trim();
  if (!targetName) {
    alert(t('alerts.enterHighlightName'));
    return;
  }

  const type = config.newHighlightType;
  const worldUrl = config.globalSettings?.worldUrl || "https://tr1.klanlar.org";
  const cleanUrl = cleanWorldUrl(worldUrl);

  if (!extractWorldId(cleanUrl)) return;

  let targetData = [];
  try {
    const { ally, player } = await fetchWorldData(cleanUrl);
    targetData = type === 'Player' ? player : ally;
  } catch (error) {
    alert(t('alerts.worldDataFetchErrorShort'));
    return;
  }

  const searchTarget = cleanString(targetName);
  let exists = false;
  let officialName = "";

  for (let item of targetData) {
    if (type === 'Player') {
      const rawName = item[1];
      if (cleanString(rawName) === searchTarget) {
        exists = true;
        officialName = rawName;
        break;
      }
    } else {
      const rawName = item[1];
      const rawTag = item[2] || "";
      if (cleanString(rawTag) === searchTarget || cleanString(rawName) === searchTarget) {
        exists = true;
        officialName = rawTag;
        break;
      }
    }
  }

  if (!exists) {
    alert(type === 'Player'
      ? t('alerts.playerNotFound', { name: targetName })
      : t('alerts.tribeNotFound', { name: targetName })
    );
    return;
  }
};


  const handleAddContinent = (cIndex, config) => {
    const cont = config.newContinent?.trim();
    if (!cont) return;

    // Sadece 0 ile 99 arası geçerli bir kıta numarası mı kontrolü
    if (isNaN(cont) || parseInt(cont) < 0 || parseInt(cont) > 99) {
      alert(t('alerts.invalidContinent'));
      return;
    }

    // Mevcut virgüllü string'i diziye çevir
    const currentArray = config.selectedContinents
      ? config.selectedContinents.split(',').map(s => s.trim()).filter(s => s)
      : [];

    if (currentArray.includes(cont)) {
      alert(t('alerts.continentAlreadyAdded'));
      return;
    }

    // Yeni kıtayı ekle ve tekrar virgüllü string'e çevirerek kaydet
    currentArray.push(cont);
    updateConfig(cIndex, 'selectedContinents', null, currentArray.join(','));

    // Eklendikten sonra kutucuğu temizle
    updateConfig(cIndex, 'newContinent', null, '');
  };

  const handleRemoveContinent = (cIndex, contToRemove, config) => {
    const currentArray = config.selectedContinents
      ? config.selectedContinents.split(',').map(s => s.trim()).filter(s => s)
      : [];

    // İlgili kıtayı diziden çıkar ve tekrar string olarak kaydet
    const updatedArray = currentArray.filter(c => c !== contToRemove);
    updateConfig(cIndex, 'selectedContinents', null, updatedArray.join(','));
  };

  // --- KAYDETME İŞLEMİ (ÇOKLU) ---
  const generateConfigPayload = (config) => ({
    global_settings: {
      profile_name: config.profileName.trim(),
      special_access_id: config.globalSettings.specialId || "[EMPTY]",
      world_link: config.globalSettings.worldUrl || "[EMPTY]",
      telegram_bot_token: config.globalSettings.botToken || "[EMPTY]",
      telegram_chat_id: config.globalSettings.chatId || "[EMPTY]",
      language: config.globalSettings.language || "tr",
      notification_type: config.globalSettings.notificationType || "text"
    },
    // Hedef bazlı filtreler
    monitored_players: config.entities.filter(e => e.type === 'Player').map(p => ({
      name: p.name,
      active_filters: Object.keys(p.filters).filter(k => p.filters[k])
    })),
    monitored_tribes: config.entities.filter(e => e.type === 'Tribe').map(t => ({
      tag: t.name,
      active_filters: Object.keys(t.filters).filter(k => t.filters[k])
    })),

    // ── Global takip ayarları ──
    continent_tracking: config.selectedContinents || '',
    full_tracking: config.fullTracking || false,

    // ── Periyodik özetler (bot: hourlyReport / dailyReport / weeklyReport / worldOverview) ──
    // Saat dilimi seçilmediyse tarayıcınınki (bot saatleri buna göre yorumlar, yaz saatini kendisi hesaplar)
    periodic_reports: {
      ...defaultPeriodicReports,
      ...(config.periodicReports || {}),
      timezone: config.periodicReports?.timezone || browserTimeZone()
    },

    // ── Alt sınırlar ve sessiz saatler ──
    notification_rules: { ...defaultNotificationRules, ...(config.notificationRules || {}) },

    // ── Bölge takibi ve otomatik savaş raporu ──
    ...watchPayload(config)
  });

  const handleSave = async () => {
    let successCount = 0;
    let errorCount = 0;
    let newLicensesToAdd = [];
    const ready = [];

    for (let i = 0; i < configs.length; i++) {
      const config = configs[i];
      const specialId = config.globalSettings.specialId?.trim();
      const profileName = config.profileName?.trim();

      if (!profileName && !specialId && config.entities.length === 0) continue;

      if (!profileName) {
        // İndeks numarasını değişken olarak gönderiyoruz
        alert(t('alerts.profileNameEmpty', { index: i + 1 }));
        return;
      }

      if (!whatsapp && (!specialId || specialId === "[EMPTY]")) {
        // Profil adını değişken olarak gönderiyoruz
        alert(t('alerts.specialIdEmpty', { name: profileName }));
        return;
      }

      const incomplete = findIncomplete(config);
      if (incomplete) {
        alert(`${profileName} · ${t(incomplete === 'area' ? 'area.bad' : 'war.empty')}`);
        return;
      }

      if (whatsapp) {
        ready.push(config);
        continue;
      }

      try {
        const payload = generateConfigPayload(config);
        const userRef = doc(db, "users", specialId);
        await setDoc(userRef, payload, { merge: true });
        successCount++;
        newLicensesToAdd.push(specialId);
      } catch (error) {
        console.error("Kayıt hatası: ", error);
        errorCount++;
      }
    }

    if (whatsapp) {
      if (ready.length === 0) alert(t('alerts.saveNoData'));
      else if (!await saveWhatsapp(ready)) alert(t('alerts.saveError', { count: ready.length }));
      else alert(t('alerts.saveSuccess', { count: ready.length }));
      return;
    }

    if (newLicensesToAdd.length > 0) {
      try {
        const licenseRef = doc(db, "admin_system", "licenses");
        // arrayUnion: Sadece diziye ekler, zaten varsa mükerrer eklemez
        await setDoc(licenseRef, {
          valid_keys: arrayUnion(...newLicensesToAdd)
        }, { merge: true });
      } catch (licenseError) {
        console.error("Lisans otomatik ekleme hatası: ", licenseError);
      }
    }

    if (successCount > 0) alert(t('alerts.saveSuccess', { count: successCount }));
    if (errorCount > 0) alert(t('alerts.saveError', { count: errorCount }));
    if (successCount === 0 && errorCount === 0) alert(t('alerts.saveNoData'));
  };

  // --- BAŞKA CİHAZDAKİ (UZAKTAN) PROFİLİ SİLME ---
  const handleRemoteDelete = async () => {
    const idToTrash = remoteSpecialId.trim();
    if (!idToTrash) {
      alert(t('alerts.enterSpecialId') || "Lütfen silmek istediğiniz Special ID'yi girin.");
      return;
    }

    if (window.confirm(t('alerts.confirmRemoteDelete') || "Bu Special ID'ye ait tüm veriler veritabanından kalıcı olarak silinecek. Emin misiniz?")) {
      try {
        await deleteDoc(doc(db, "users", idToTrash));

        // Ekranda (local state) tesadüfen bu id ile eşleşen profil varsa, onu da ekrandan kaldıralım
        setConfigs(prev => prev.filter(c => c.globalSettings?.specialId !== idToTrash));

        alert(t('alerts.remoteDeleteSuccess') || "Profil veritabanından başarıyla silindi.");
        setRemoteSpecialId("");
        setShowRemoteDelete(false); // İşlem bitince alanı geri kapat
      } catch (error) {
        console.error("Uzaktan silme hatası:", error);
        alert(t('alerts.remoteDeleteError') || "Silme işlemi sırasında bir hata oluştu. ID'yi kontrol edin.");
      }
    }
  };

  return (
    <div className="twcu-container">
      <div className="twcu-panel">
        <div className="twcu-header-container">
          <div className="twcu-header-main">
            <h2 className="twcu-header" style={{ userSelect: 'none', touchAction: 'manipulation' }} onClick={whatsapp ? undefined : tapTitle}>{whatsapp ? whatsapp.title : t('header.title')}</h2>
            <p className="twcu-subtitle">{whatsapp ? whatsapp.subtitle : t('header.subtitle')}</p>
          </div>

          {!whatsapp && <button
            onClick={() => setShowInfoPanel(!showInfoPanel)}
            className="twcu-info-btn"
          >
            <IconInfo />
            <span>{showInfoPanel ? t('header.hideInfo') : t('header.showInfo')}</span>
          </button>}
        </div>

        {whatsapp ? whatsapp.status : showEntry && <PrivateEntry to="/whatsapp-bildirim" title="WhatsApp" />}

        {/* --- BİLGİLENDİRME PANELİ --- */}
        {showInfoPanel && !whatsapp && (
          <div style={{
            backgroundColor: 'var(--surface-3)',
            borderLeft: '4px solid #ef4444',
            padding: '16px 24px',
            marginBottom: '24px',
            borderRadius: '0 8px 8px 0',
            fontSize: '14px',
            color: 'var(--text-2)',
            lineHeight: '1.7',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
          }}>
            <h4 style={{ margin: '0 0 16px 0', color: '#ffffff', fontSize: '18px', fontWeight: '600' }}>
              {t('infoPanel.title')}
            </h4>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Temel Ayarlar */}
              <ul style={{ margin: 0, paddingLeft: '24px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <li><strong style={{ color: '#ffffff' }}>{t('infoPanel.profileNameTitle')}</strong> <span dangerouslySetInnerHTML={{ __html: t('infoPanel.profileNameDesc') }} /></li>
                <li><strong style={{ color: '#ffffff' }}>{t('infoPanel.specialIdTitle')}</strong> <span dangerouslySetInnerHTML={{ __html: t('infoPanel.specialIdDesc') }} /></li>
                <li><strong style={{ color: '#ffffff' }}>{t('infoPanel.worldLinkTitle')}</strong> <span dangerouslySetInnerHTML={{ __html: t('infoPanel.worldLinkDesc') }} /></li>
                <li><strong style={{ color: '#ffffff' }}>{t('infoPanel.botTokenTitle')}</strong> <span dangerouslySetInnerHTML={{ __html: t('infoPanel.botTokenDesc') }} /></li>
              </ul>

              {/* Yeni Özellikler Ayırıcı */}
              <div style={{ height: '1px', backgroundColor: 'var(--surface-3)', margin: '4px 0' }}></div>

              {/* Takip ve Modüller */}
              <ul style={{ margin: 0, paddingLeft: '24px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <li><strong style={{ color: 'var(--gold)' }}>{t('infoPanel.filtersInfo')}</strong>{t('infoPanel.filtersInfoDesc')}</li>
                <li><strong style={{ color: 'var(--gold)' }}>{t('infoPanel.continentTrackingTitle')}</strong> {t('infoPanel.continentTrackingDesc')}</li>
                <li><strong style={{ color: 'var(--copper)' }}>{t('infoPanel.fullTrackingTitle')}</strong> <span dangerouslySetInnerHTML={{ __html: t('infoPanel.fullTrackingDesc') }} /></li>
              </ul>
            </div>

          </div>
        )}

        {/* --- AKORDEON DÖNGÜSÜ --- */}
        {configs.map((config, cIndex) => (
          <div key={config.uiId} style={{ marginBottom: '20px', border: '1px solid var(--line-2)', borderRadius: '10px', overflow: 'hidden', backgroundColor: 'var(--surface-2)' }}>

            <div
              style={{ padding: '15px 20px', backgroundColor: 'var(--surface-3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderBottom: config.isExpanded ? '1px solid #444' : 'none' }}
              onClick={() => toggleAccordion(cIndex)}
            >
              <h3 style={{ margin: 0, color: 'var(--text-2)', fontSize: '18px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ color: 'var(--danger)' }}>⚙️ {config.profileName || `${t('profile.newProfile')} ${cIndex + 1}`}</span>
                <span style={{ color: 'var(--text-3)', fontSize: '14px' }}>({getWorldName(config.globalSettings.worldUrl)})</span>
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                <button
                  onClick={(e) => { e.stopPropagation(); removeProfile(cIndex); }}
                  style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', fontSize: '14px', textDecoration: 'underline' }}
                >
                  {t('profile.delete')}
                </button>
                {config.isExpanded ? <IconChevronUp /> : <IconChevronDown />}
              </div>
            </div>

            {config.isExpanded && (
              <div style={{ padding: '20px' }}>

                {/* PROFIL & GLOBAL SETTINGS */}
                <div className="section-block">
                  <h3 className="section-title">{t('settings.basicSettings')}</h3>

                  <div className="settings-grid">

                    {/* --- 1. Profile Name Field --- */}
                    <div className="form-group">
                      <label>
                        {t('settings.profileNameLabel')}
                        <span className="required-badge">{t('settings.required')}</span>
                      </label>
                      <input
                        type="text"
                        className={`twcu-input ${!config.profileName ? 'is-invalid' : ''}`}
                        placeholder={t('settings.profileNamePlaceholder')}
                        value={config.profileName}
                        onChange={(e) => updateConfig(cIndex, 'profileName', null, e.target.value)}
                      />
                      {!config.profileName && (
                        <small className="error-msg">{t('settings.fieldCannotBeEmpty')}</small>
                      )}
                    </div>

                    {/* --- 2. Special ID Field (Gizle/Göster ve Üret Butonu) --- */}
                    {!whatsapp && <div className="form-group">
                      <label>
                        {t('settings.specialIdLabel')}
                        <span className="required-badge">{t('settings.required')}</span>
                      </label>
                      <div className="flex-row-group">
                        <div className="input-wrapper">
                          <input
                            type={showSecrets[`${config.uiId}_id`] ? "text" : "password"}
                            className="twcu-input has-icon is-monospace"
                            placeholder={t('settings.specialIdPlaceholder') || "Sistem otomatik üretecek"}
                            value={config.globalSettings.specialId}
                            readOnly // <--- Kullanıcının elle yazmasını engeller (sadece kopyalamaya izin verir)
                            style={{ cursor: 'not-allowed', opacity: 0.8 }} // <--- Tıklanamaz hissi verir
                          // onChange satırı tamamen silindi
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => toggleSecret(`${config.uiId}_id`)}
                          >
                            {showSecrets[`${config.uiId}_id`] ? <IconEyeOff /> : <IconEye />}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="btn-generate"
                          disabled={!!config.globalSettings.specialId}
                          onClick={() => generateSpecialId(cIndex, config.globalSettings.specialId)}
                        >
                          ⚙️ {t('settings.generateIdBtn')}
                        </button>
                      </div>
                    </div>}

                    {/* --- 3. World Link Field --- */}
                    <div className="form-group">
                      <label>{t('settings.worldLinkLabel')}</label>
                      <input
                        type="url"
                        className="twcu-input"
                        placeholder={t('settings.worldLinkPlaceholder')}
                        value={config.globalSettings.worldUrl}
                        onChange={(e) => updateConfig(cIndex, 'globalSettings', 'worldUrl', e.target.value)}
                      />
                    </div>

                    {/* --- DİL SEÇİMİ (24 DİL) --- */}
                    <div className="form-group">
                      <label>{t('settings.languageLabel') || "Rapor Dili"}</label>
                      <select
                        className="twcu-input"
                        value={config.globalSettings.language || 'tr'}
                        onChange={(e) => updateConfig(cIndex, 'globalSettings', 'language', e.target.value)}
                        style={{ cursor: 'pointer' }}
                      >
                        {languages.map(lang => (
                          <option key={lang.code} value={lang.code}>
                            {lang.label} ({lang.code.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* --- BİLDİRİM TÜRÜ SEÇİMİ (GÖRSEL / İKİSİ / YAZI) --- */}
                    <div className="form-group">
                      <label>{t('settings.notificationTypeLabel') || "Bildirim Türü"}</label>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => updateConfig(cIndex, 'globalSettings', 'notificationType', 'image')}
                          style={{
                            flex: '1 1 0', minWidth: 0, padding: '10px 4px', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s',
                            backgroundColor: config.globalSettings.notificationType === 'image' ? 'var(--danger-solid)' : 'var(--surface-3)',
                            border: config.globalSettings.notificationType === 'image' ? '1px solid var(--danger-solid)' : '1px solid var(--line-2)',
                            color: config.globalSettings.notificationType === 'image' ? '#fff' : 'var(--text-3)',
                            display: 'flex', justifyContent: 'center', alignItems: 'center'
                          }}
                          title={t('settings.typeImage') || "Görsel (Resimli) Bildirim"}
                        >
                          <IconImage />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateConfig(cIndex, 'globalSettings', 'notificationType', 'both')}
                          style={{
                            flex: '1 0 auto', padding: '10px 4px', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s',
                            backgroundColor: config.globalSettings.notificationType === 'both' ? 'var(--danger-solid)' : 'var(--surface-3)',
                            border: config.globalSettings.notificationType === 'both' ? '1px solid var(--danger-solid)' : '1px solid var(--line-2)',
                            color: config.globalSettings.notificationType === 'both' ? '#fff' : 'var(--text-3)',
                            display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '4px'
                          }}
                          title={t('settings.typeBoth')}
                          aria-label={t('settings.typeBoth')}
                        >
                          <IconImage /><span aria-hidden="true">+</span><IconText />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateConfig(cIndex, 'globalSettings', 'notificationType', 'text')}
                          style={{
                            flex: '1 1 0', minWidth: 0, padding: '10px 4px', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s',
                            backgroundColor: config.globalSettings.notificationType === 'text' || !config.globalSettings.notificationType ? 'var(--danger-solid)' : 'var(--surface-3)',
                            border: config.globalSettings.notificationType === 'text' || !config.globalSettings.notificationType ? '1px solid var(--danger-solid)' : '1px solid var(--line-2)',
                            color: config.globalSettings.notificationType === 'text' || !config.globalSettings.notificationType ? '#fff' : 'var(--text-3)',
                            display: 'flex', justifyContent: 'center', alignItems: 'center'
                          }}
                          title={t('settings.typeText') || "Metin (Yazılı) Bildirim"}
                        >
                          <IconText />
                        </button>
                      </div>
                    </div>

                    
                    {!whatsapp && <>
                    {/* --- 4. Bot Token Field (Gizle/Göster Var) --- */}
                    <div className="form-group">
                      <label>{t('settings.botTokenLabel')}</label>
                      <div className="input-wrapper">
                        <input
                          type={showSecrets[`${config.uiId}_bot`] ? "text" : "password"}
                          className="twcu-input has-icon"
                          placeholder={t('settings.botTokenPlaceholder')}
                          value={config.globalSettings.botToken}
                          onChange={(e) => updateConfig(cIndex, 'globalSettings', 'botToken', e.target.value)}
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => toggleSecret(`${config.uiId}_bot`)}
                        >
                          {showSecrets[`${config.uiId}_bot`] ? <IconEyeOff /> : <IconEye />}
                        </button>
                      </div>
                    </div>

                    {/* --- 5. Chat ID Field (Gizle/Göster Var) --- */}
                    <div className="form-group">
                      <label>{t('settings.chatIdLabel')}</label>
                      <div className="input-wrapper">
                        <input
                          type={showSecrets[`${config.uiId}_chat`] ? "text" : "password"}
                          className="twcu-input has-icon"
                          placeholder={t('settings.chatIdPlaceholder')}
                          value={config.globalSettings.chatId}
                          onChange={(e) => updateConfig(cIndex, 'globalSettings', 'chatId', e.target.value)}
                        />
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => toggleSecret(`${config.uiId}_chat`)}
                        >
                          {showSecrets[`${config.uiId}_chat`] ? <IconEyeOff /> : <IconEye />}
                        </button>
                      </div>
                    </div>
                    </>}

                  </div>
                </div>

                {/* ADD NEW TARGET */}
                <div className="section-block target-section">
                  <h3 className="section-title">{t('targets.addNewTarget')}</h3>

                  <div className="form-group target-input-group">
                    <label className="input-label">{t('targets.inputLabel')}</label>
                    <input
                      type="text"
                      className="twcu-input modern-input"
                      placeholder={t('targets.inputPlaceholder')}
                      value={config.newName}
                      onChange={(e) => updateConfig(cIndex, 'newName', null, e.target.value)}
                    />
                  </div>

                  <div className="filter-selection-area">
                    <label className="input-label">{t('targets.selectFilters')}</label>
                    <div className="modern-filter-grid">
                      {Object.keys(filterDefinitions).map(key => {
                        const isActive = config.newFilters[key] || false;

                        return (
                          <div
                            key={`new-${key}`}
                            className={`modern-toggle-chip ${isActive ? 'active' : ''}`}
                            onClick={() => updateConfig(cIndex, 'newFilters', key, !isActive)}
                          >
                            <div className="chip-icon">{filterDefinitions[key].icon}</div>
                            <span className="chip-label">{filterDefinitions[key].label}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="filter-actions">
                      {(() => {
                        const allKeys = Object.keys(filterDefinitions);
                        const isAllSelected = allKeys.every(key => config.newFilters[key] === true);

                        return (
                          <button
                            className={`btn-action-outline ${isAllSelected ? 'active-all' : ''}`}
                            onClick={() => handleSelectAllFilters(cIndex, config.newFilters)}
                          >
                            <IconCheckAll className="icon-sm" />
                            <span>{isAllSelected ? t('targets.clearAll') : t('targets.selectAll')}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="action-buttons-grid">
                    <button
                      className="btn btn-primary btn-player"
                      onClick={() => validateAndAddEntity(cIndex, config, 'Player')}
                    >
                      <span className="btn-icon">👤</span> {t('targets.addAsPlayer')}
                    </button>

                    <button
                      className="btn btn-primary btn-tribe"
                      onClick={() => validateAndAddEntity(cIndex, config, 'Tribe')}
                    >
                      <span className="btn-icon">🛡️</span> {t('targets.addAsTribe')}
                    </button>
                  </div>
                </div>

                {/* MANAGE NOTIFICATIONS */}
                <div className="section-block manage-section">
                  <h3 className="section-title">{t('targets.manageTargets')}</h3>
                  <div className="entities-container">
                    {config.entities.length === 0 ? (
                      <div className="empty-state">
                        <span className="empty-icon">📭</span>
                        <p>{t('targets.emptyState')}</p>
                      </div>
                    ) : (
                      config.entities.map(ent => (
                        <div className={`entity-card ${ent.isHidden ? 'is-hidden' : ''}`} key={ent.id}>

                          <div className="entity-actions-top-right">
                            <button
                              className={`btn-icon-visibility ${ent.isHidden ? 'hidden-active' : ''}`}
                              onClick={() => handleToggleVisibility(cIndex, ent.id, config.entities)}
                              title={ent.isHidden ? t('common.show') : t('common.hide')}
                            >
                              {ent.isHidden ? '👁️‍🗨️' : '👁️'}
                            </button>

                            <button
                              className="btn-icon-danger"
                              onClick={() => {
                                const isConfirmed = window.confirm(t('targets.deleteConfirm'));
                                if (isConfirmed) {
                                  handleRemoveEntity(cIndex, ent.id, config.entities);
                                }
                              }}
                              title={t('common.delete')}
                            >
                              <IconTrash />
                            </button>
                          </div>

                          <div className="entity-header">
                            <span className={`type-badge ${ent.type === 'Player' ? 'badge-player' : 'badge-tribe'}`}>
                              {ent.type === 'Player' ? t('targets.playerBadge') : t('targets.tribeBadge')}
                            </span>
                            <h4 className="entity-name" style={{ color: ent.isHidden ? '#888' : 'inherit' }}>
                              {ent.name}
                            </h4>
                          </div>

                          {!ent.isHidden && (
                            <div className="entity-filters-scroll">
                              {Object.keys(filterDefinitions).map(key => {
                                const isActive = ent.filters[key] || false;
                                return (
                                  <div
                                    key={`${ent.id}-${key}`}
                                    className={`mini-chip ${isActive ? 'active' : ''}`}
                                    onClick={() => handleToggleEntityFilter(cIndex, ent.id, key, config.entities)}
                                    title={filterDefinitions[key].label}
                                  >
                                    <div className="chip-icon">{filterDefinitions[key].icon}</div>
                                    <span className="chip-label-mini">{filterDefinitions[key].label}</span>
                                  </div>
                                )
                              })}
                            </div>
                          )}

                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* === ALT SINIRLAR VE SESSİZ SAATLER === */}
                {(() => {
                  // Eski kayıtlarda notificationRules yok: varsayılanla tamamla
                  const rules = { ...defaultNotificationRules, ...(config.notificationRules || {}) };
                  const setRule = (alan, deger) => updateConfig(cIndex, 'notificationRules', null, { ...rules, [alan]: deger });
                  const labelStyle = { fontSize: '13px', color: 'var(--text-2)' };
                  const toggle = (key) => (
                    <label className="modern-toggle">
                      <input type="checkbox" checked={!!rules[key]} onChange={(e) => setRule(key, e.target.checked)} />
                      <div className="toggle-slider"></div>
                      <span className="toggle-label">
                        {t(`rules.${key === 'dropWallOnly' ? 'wallOnly' : key === 'quietLosses' ? 'losses' : key}`)}
                        <small style={{ display: 'block', color: 'var(--text-3)' }}>
                          {t(`rules.${key === 'dropWallOnly' ? 'wallOnly' : key === 'quietLosses' ? 'losses' : key}Desc`)}
                        </small>
                      </span>
                    </label>
                  );
                  return (
                    <div className="section-block">
                      <h3 className="section-title" style={{ marginBottom: '8px' }}>{t('rules.title')}</h3>
                      <p style={{ ...labelStyle, margin: '0 0 12px 0' }}>{t('rules.limitsDesc')}</p>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                        {limitFields.map(({ key, label, icon, options }) => (
                          <label key={key} style={{ ...labelStyle, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '6px' }}>
                            <span>{icon} {t(label)}</span>
                            <select className="twcu-input" style={{ cursor: 'pointer' }}
                              value={rules[key]}
                              onChange={(e) => setRule(key, Number(e.target.value))}>
                              {options.map(n => (
                                <option key={n} value={n}>{n === 0 ? t('rules.all') : `≥ ${n.toLocaleString('tr-TR')}`}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {toggle('dropWallOnly')}
                        {toggle('quietEnabled')}
                        {rules.quietEnabled && (
                          <>
                            <div style={scheduleRowStyle}>
                              <label style={labelStyle}>{t('rules.from')}{' '}
                                <input type="time" className="twcu-input" style={{ width: '120px' }}
                                  value={rules.quietStart}
                                  onChange={(e) => setRule('quietStart', e.target.value || '23:00')} />
                              </label>
                              <label style={labelStyle}>{t('rules.to')}{' '}
                                <input type="time" className="twcu-input" style={{ width: '120px' }}
                                  value={rules.quietEnd}
                                  onChange={(e) => setRule('quietEnd', e.target.value || '07:00')} />
                              </label>
                              <label style={{ ...labelStyle, maxWidth: '100%', minWidth: 0 }}>{t('rules.mode')}{' '}
                                <select className="twcu-input" style={{ width: '270px', maxWidth: '100%', cursor: 'pointer' }}
                                  value={rules.quietMode}
                                  onChange={(e) => setRule('quietMode', e.target.value)}>
                                  {quietModes.filter(m => !whatsapp || m !== 'silent').map(m => <option key={m} value={m}>{t(`rules.${m}`)}</option>)}
                                </select>
                              </label>
                              <small style={{ color: 'var(--text-3)' }}>
                                {t('rules.timezone', { tz: config.periodicReports?.timezone || browserTimeZone() })}
                              </small>
                            </div>
                            {toggle('quietLosses')}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* === PERİYODİK ÖZET RAPORLARI === */}
                {(() => {
                  // Eski kayıtlarda periodicReports yok: varsayılanla tamamla
                  const pr = { ...defaultPeriodicReports, ...(config.periodicReports || {}) };
                  const anyOn = pr.hourlyReport || pr.dailyReport || pr.weeklyReport;
                  return (
                    <div className="section-block">
                      <h3 className="section-title" style={{ marginBottom: '8px' }}>{t('periodicReports.title')}</h3>
                      <p style={{ fontSize: '13px', color: 'var(--text-2)', margin: '0 0 16px 0' }}>
                        {t('periodicReports.description')}
                      </p>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {reportKeys.map(key => {
                          const disabled = key === 'mapVideo' ? !pr.weeklyReport
                            : key === 'dailyGrowth' ? !pr.dailyReport
                            : reportExtraKeys.includes(key) && !pr.dailyReport && !pr.weeklyReport;
                          return (
                            <label key={key} className="modern-toggle" style={{ opacity: disabled ? 0.5 : 1 }}>
                              <input
                                type="checkbox"
                                checked={!!pr[key]}
                                onChange={(e) => updateConfig(cIndex, 'periodicReports', null, { ...pr, [key]: e.target.checked })}
                              />
                              <div className="toggle-slider"></div>
                              <span className="toggle-label">
                                {t(`periodicReports.${key}`)}
                                <small style={{ display: 'block', color: 'var(--text-3)' }}>{t(`periodicReports.${key}Desc`)}</small>
                              </span>
                            </label>
                          );
                        }).flatMap((toggle, i) => {
                          // Günlük: saat · Haftalık: gün + saat (açıkken)
                          const key = reportKeys[i];
                          const setPr = (alan, deger) => updateConfig(cIndex, 'periodicReports', null, { ...pr, [alan]: deger });
                          if (key === 'dailyReport' && pr.dailyReport) {
                            return [toggle, (
                              <div key="dailySchedule" style={scheduleRowStyle}>
                                <label style={{ fontSize: '13px', color: 'var(--text-2)' }}>{t('periodicReports.sendAt')}</label>
                                <input type="time" className="twcu-input" style={{ width: '120px' }}
                                  value={pr.dailyTime || '00:00'}
                                  onChange={(e) => setPr('dailyTime', e.target.value || '00:00')} />
                              </div>
                            )];
                          }
                          if (key === 'weeklyReport' && pr.weeklyReport) {
                            return [toggle, (
                              <div key="weeklySchedule" style={scheduleRowStyle}>
                                <label style={{ fontSize: '13px', color: 'var(--text-2)' }}>{t('periodicReports.sendDay')}</label>
                                <select className="twcu-input" style={{ width: '160px', cursor: 'pointer' }}
                                  value={Number(pr.weeklyDay) || 0}
                                  onChange={(e) => setPr('weeklyDay', Number(e.target.value))}>
                                  {weekdayNames(i18n.language).map((ad, gun) => (
                                    <option key={gun} value={gun}>{ad}</option>
                                  ))}
                                </select>
                                <label style={{ fontSize: '13px', color: 'var(--text-2)' }}>{t('periodicReports.sendAt')}</label>
                                <input type="time" className="twcu-input" style={{ width: '120px' }}
                                  value={pr.weeklyTime || '00:00'}
                                  onChange={(e) => setPr('weeklyTime', e.target.value || '00:00')} />
                              </div>
                            )];
                          }
                          return [toggle];
                        })}
                      </div>

                      {(pr.dailyReport || pr.weeklyReport) && (
                        <div style={{ marginTop: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            <label style={{ fontSize: '13px', color: 'var(--text-2)' }}>{t('periodicReports.timezone')}</label>
                            <select className="twcu-input" style={{ width: '260px', cursor: 'pointer' }}
                              value={pr.timezone || browserTimeZone()}
                              onChange={(e) => updateConfig(cIndex, 'periodicReports', null, { ...pr, timezone: e.target.value })}>
                              {timeZoneList(pr.timezone || browserTimeZone()).map(tz => (
                                <option key={tz} value={tz}>{timeZoneLabel(tz)}</option>
                              ))}
                            </select>
                          </div>
                          <small style={{ display: 'block', marginTop: '8px', color: 'var(--text-3)' }}>
                            {t('periodicReports.timezoneNote', { tz: pr.timezone || browserTimeZone() })}
                          </small>
                        </div>
                      )}

                      {anyOn && config.entities.length === 0 && (
                        <small style={{ display: 'block', marginTop: '12px', color: 'var(--danger)' }}>
                          {t('periodicReports.noTargetsWarning')}
                        </small>
                      )}
                    </div>
                  );
                })()}

                {/* === OTOMATİK SAVAŞ RAPORU VE BÖLGE TAKİBİ === */}
                <WarReports
                  value={config.warReports || []}
                  onChange={(change) => updateList(cIndex, 'warReports', change)}
                  worldUrl={config.globalSettings.worldUrl}
                  dailyTime={config.periodicReports?.dailyTime || '00:00'}
                  onDailyTime={(time) => updateConfig(cIndex, 'periodicReports', 'dailyTime', time)}
                  timeZone={config.periodicReports?.timezone || browserTimeZone()}
                />
                <AreaWatch
                  value={config.areaWatch || []}
                  onChange={(change) => updateList(cIndex, 'areaWatch', change)}
                />

                {/* === YENİ: FULL TAKİP & KITA TAKİBİ BİRLEŞİK BLOK === */}
                <div className="section-block" style={{ border: '1px solid #ff4d4d', backgroundColor: 'rgba(255, 77, 77, 0.05)' }}>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '30px' }}>

                    {/* ================= SOL TARAF: FULL TAKİP ================= */}
                    <div style={{ flex: '1 1 300px', borderRight: '1px dashed rgba(255, 77, 77, 0.3)', paddingRight: '20px' }}>
                      <h3 className="section-title" style={{ color: 'var(--danger)', marginBottom: '8px' }}>
                        {t('fullTracking.title')}
                      </h3>
                      <p style={{ fontSize: '13px', color: 'var(--text-2)', margin: '0 0 16px 0' }}>
                        {t('fullTracking.description')}
                      </p>

                      <label className="modern-toggle">
                        <input
                          type="checkbox"
                          checked={config.fullTracking}
                          onChange={(e) => updateConfig(cIndex, 'fullTracking', null, e.target.checked)}
                        />
                        <div className="toggle-slider" style={{ backgroundColor: config.fullTracking ? 'var(--danger-solid)' : '' }}></div>
                        <span className="toggle-label" style={{ color: config.fullTracking ? 'var(--danger)' : 'var(--text)', fontWeight: config.fullTracking ? 'bold' : 'normal' }}>
                          {config.fullTracking ? t('fullTracking.active') : t('fullTracking.inactive')}
                        </span>
                      </label>
                    </div>

                    {/* ================= SAĞ TARAF: KITA TAKİBİ ================= */}
                    <div style={{ flex: '1 1 300px' }}>
                      <h3 className="section-title" style={{ color: 'var(--danger)', marginBottom: '8px' }}>
                        {t('continentTracking.title')}
                      </h3>
                      <p style={{ fontSize: '13px', color: 'var(--text-2)', margin: '0 0 16px 0' }}>
                        {t('continentTracking.description')}
                      </p>

                      {/* Kıta Ekleme Inputu ve Butonu */}
                      <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                        <input
                          type="number"
                          className="twcu-input"
                          placeholder={t('continentTracking.placeholder')}
                          value={config.newContinent || ''}
                          onChange={(e) => updateConfig(cIndex, 'newContinent', null, e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleAddContinent(cIndex, config); }}
                          style={{ width: '60%' }}
                          min="0"
                          max="99"
                        />
                        <button
                          className="btn"
                          onClick={() => handleAddContinent(cIndex, config)}
                          style={{ background: 'var(--danger-solid)', color: '#fff' }}
                        >
                          {t('common.add')}
                        </button>
                      </div>

                      {/* Eklenen Kıtaların Listelendiği Alan (Pill Tasarımı) */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {config.selectedContinents && config.selectedContinents.split(',').map((cont, idx) => {
                          const c = cont.trim();
                          if (!c) return null;

                          return (
                            <div key={idx} className="war-pair-pill" style={{ padding: '6px 12px', fontSize: '13.5px', border: '1px solid #ff4d4d' }}>
                              {t('continentTracking.continentPrefix')} <strong>{c}</strong>
                              <button
                                onClick={() => handleRemoveContinent(cIndex, c, config)}
                                className="btn-icon-danger"
                                style={{ marginLeft: '4px' }}
                                title={t('common.delete')}
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}

                        {(!config.selectedContinents || config.selectedContinents.trim() === "") && (
                          <span style={{ fontSize: '13px', color: 'var(--text-3)', fontStyle: 'italic' }}>{t('continentTracking.noContinentAdded')}</span>
                        )}
                      </div>

                    </div>

                  </div>
                </div>

              </div>
            )}
          </div>
        ))}

        {/* --- GİZLİ (HAYALET) YENİ PROFIL EKLEME ALANI --- */}
        <div
          style={{
            marginBottom: '20px',
            border: '1px dashed var(--line-2)',
            borderRadius: '10px',
            backgroundColor: 'var(--surface-2)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '15px',
            opacity: 0.7,
            transition: 'opacity 0.2s'
          }}
          onMouseEnter={(e) => e.currentTarget.style.opacity = '1'}
          onMouseLeave={(e) => e.currentTarget.style.opacity = '0.7'}
          onClick={addNewProfile}
        >
          <span style={{ color: 'var(--text-3)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '16px' }}>
            <IconPlus /> {t('profile.createNewProfile')}
          </span>
        </div>

        {/* KAYDET BUTONU */}
        <button className="btn btn-save" onClick={handleSave} style={{ width: '100%', fontSize: '18px', padding: '15px' }}>
          💾 {t('settings.saveAllConfigs')}
        </button>
        {/* --- UZAKTAN (DIŞARIDAN) PROFIL SİLME LİNKİ --- */}
        {!whatsapp && <div style={{ marginTop: '20px', textAlign: 'center' }}>
          <button
            onClick={() => setShowRemoteDelete(!showRemoteDelete)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-3)',
              textDecoration: 'underline',
              cursor: 'pointer',
              fontSize: '14px',
              transition: 'color 0.2s'
            }}
            onMouseEnter={(e) => e.target.style.color = '#ef4444'}
            onMouseLeave={(e) => e.target.style.color = '#888'}
          >
            {t('settings.remoteDeleteToggle') || "Farklı bir cihazdaki profili ID ile silmek istiyorum"}
          </button>

          {showRemoteDelete && (
            <div style={{
              marginTop: '15px',
              padding: '15px',
              backgroundColor: 'var(--surface-2)',
              border: '1px solid #ef4444',
              borderRadius: '8px',
              display: 'flex',
              gap: '10px',
              justifyContent: 'center',
              alignItems: 'center',
              flexWrap: 'wrap',
              animation: 'fadeIn 0.3s ease-in-out'
            }}>
              <input
                type="text"
                className="twcu-input"
                placeholder="Special Access ID"
                value={remoteSpecialId}
                onChange={(e) => setRemoteSpecialId(e.target.value)}
                style={{ width: '300px', margin: 0 }}
              />
              <button
                className="btn btn-icon-danger"
                onClick={handleRemoteDelete}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#ef4444',
                  color: '#fff',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <IconTrash /> {t('common.delete') || "Kalıcı Olarak Sil"}
              </button>
            </div>
          )}
        </div>}

      </div>
    </div>
  );
};

export default NotificationSettings;