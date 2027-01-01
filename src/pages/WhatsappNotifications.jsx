// WhatsappNotifications.jsx
// Bildirim ayarlarının WhatsApp sürümü: yalnız bot sahibi şifreyle girer, ayarlar Firebase'de değil VDS'deki botta durur.
// Ayar formu NotificationSettings'in aynısıdır; burada yalnız giriş, kayıt ve WhatsApp durumu var.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import IsinLogin from '../components/IsinLogin';
import { callIsin, hasSession, logout } from '../utils/isinApi';
import NotificationSettings from './NotificationSettings';

// Sayfayı yalnız bot sahibi görür: kendi metinleri Türkçe ve İngilizce, formunki 25 dilde
const TEXT = {
    tr: {
        title: 'WhatsApp Bildirimleri', subtitle: 'Bildirimler VDS\'deki WhatsApp hesabından grubuna gider. Ayarlar yalnız VDS\'de durur.',
        back: 'Telegram bildirimleri', logout: 'Çıkış', password: 'Şifre', enter: 'Giriş', wait: 'Bekle…',
        on: 'WhatsApp bağlı', off: 'WhatsApp bağlı değil', offHint: 'VDS\'de WhatsApp Web sekmesi açık, aktarıcı "Başlat" durumunda olmalı.',
        group: 'Grup', queue: 'Sırada', dropped: 'Gönderilemeden eskiyen', last: 'Son bağlantı', never: 'henüz yok',
        test: 'Deneme mesajı gönder', tested: 'Deneme mesajı sıraya kondu.', key: 'Aktarıcı anahtarını kopyala', copied: 'Anahtar kopyalandı. VDS\'deki aktarıcıya yapıştır.',
        noKey: 'Botta /anto anahtarı yok.', saved: 'Kaydedildi: {n} profil.', loading: 'Yükleniyor…', retry: 'Yeniden dene',
        x_baglanti: 'Bota ulaşılamadı. VDS\'de bot açık mı, yeni sürüm kopyalandı mı?', x_yanlis: 'Şifre yanlış.', x_bekle: 'Çok fazla yanlış deneme. 15 dakika bekle.',
        x_sifre_yok: 'Şifre henüz belirlenmemiş. VDS\'de isin_sifre.bat dosyasını çalıştır.', x_giris: 'Girişin süresi dolmuş, şifreyi yeniden yaz.',
        x_profil: 'Kaydedilemedi: en çok 10 profil olabilir.', x_islem: 'İşlem yapılamadı.',
    },
    en: {
        title: 'WhatsApp Notifications', subtitle: 'Notifications go to your group from the WhatsApp account on the VDS. Settings are stored only on the VDS.',
        back: 'Telegram notifications', logout: 'Log out', password: 'Password', enter: 'Log in', wait: 'Wait…',
        on: 'WhatsApp connected', off: 'WhatsApp not connected', offHint: 'On the VDS, the WhatsApp Web tab must be open and the relay started.',
        group: 'Group', queue: 'In queue', dropped: 'Expired unsent', last: 'Last contact', never: 'none yet',
        test: 'Send a test message', tested: 'Test message queued.', key: 'Copy relay key', copied: 'Key copied. Paste it into the relay on the VDS.',
        noKey: 'The bot has no /anto key.', saved: 'Saved: {n} profiles.', loading: 'Loading…', retry: 'Try again',
        x_baglanti: 'The bot cannot be reached. Is it running on the VDS, with the new version copied?', x_yanlis: 'Wrong password.', x_bekle: 'Too many wrong attempts. Wait 15 minutes.',
        x_sifre_yok: 'No password is set yet. Run isin_sifre.bat on the VDS.', x_giris: 'Your login has expired, enter the password again.',
        x_profil: 'Not saved: 10 profiles at most.', x_islem: 'The action failed.',
    },
};

const PATH = '/whatsapp';
const REFRESH_MS = 30000;

const WhatsappNotifications = () => {
    const { i18n } = useTranslation();
    const lang = (i18n.language || '').startsWith('tr') ? 'tr' : 'en';
    const text = TEXT[lang];
    const errorText = useCallback((code) => text[`x_${code}`] || text.x_islem, [text]);

    const [inside, setInside] = useState(hasSession);
    const [state, setState] = useState(null);       // botun son cevabı
    const [error, setError] = useState('');
    const [note, setNote] = useState('');

    const call = useCallback(async (body) => {
        try {
            const answer = await callIsin(PATH, body);
            setState(answer);
            setError('');
            return answer;
        } catch (err) {
            setError(err.code);
            if (!hasSession()) setInside(false);
            return null;
        }
    }, []);

    const loaded = !!state;
    useEffect(() => {
        if (!inside) return undefined;
        if (!loaded) call();
        // ngrok'ta aylık istek sınırı var: gizli sekme sormaz
        const timer = setInterval(() => { if (!document.hidden && loaded) call(); }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [inside, loaded, call]);

    const when = useMemo(() => new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }), [lang]);

    if (!inside) {
        return (
            <div className="twcu-container"><div className="twcu-panel">
                <IsinLogin text={text} errorText={errorText} error={error} onDone={() => { setError(''); setInside(true); }} />
            </div></div>
        );
    }
    if (!loaded) {
        return (
            <div className="twcu-container"><div className="twcu-panel wa-status">
                <p role="status">{error ? errorText(error) : text.loading}</p>
                {error && <button type="button" onClick={() => call()}>{text.retry}</button>}
            </div></div>
        );
    }

    const save = async (profiles) => {
        const answer = await call({ islem: 'kaydet', profiller: profiles });
        setNote(answer ? text.saved.replace('{n}', answer.profiller.length) : '');
        return !!answer;
    };
    const sendTest = async () => setNote(await call({ islem: 'dene' }) ? text.tested : '');
    const copyKey = async () => {
        if (!state.anahtar) { setNote(text.noKey); return; }
        await navigator.clipboard.writeText(state.anahtar);
        setNote(text.copied);
    };
    const leave = async () => {
        await logout();
        setState(null);
        setInside(false);
    };

    const status = (
        <div className="wa-status" lang={lang}>
            <p>
                <strong className={state.acik ? 'is-on' : 'is-off'}>{state.acik ? text.on : text.off}</strong>
                <span>{text.group}: {state.grup || '–'}</span>
                <span>{text.queue}: {state.sirada}</span>
                {state.atlanan > 0 && <span>{text.dropped}: {state.atlanan}</span>}
                <span>{text.last}: {state.son ? when.format(state.son * 1000) : text.never}</span>
            </p>
            <p>{state.acik ? state.durum : text.offHint}</p>
            <div>
                <button type="button" onClick={sendTest}>{text.test}</button>
                <button type="button" onClick={copyKey}>{text.key}</button>
                <Link to="/notification-settings">{text.back}</Link>
                <button type="button" onClick={leave}>{text.logout}</button>
            </div>
            {(error || note) && <p role="status" className={error ? 'is-off' : 'is-on'}>{error ? errorText(error) : note}</p>}
        </div>
    );

    return <NotificationSettings whatsapp={{ title: text.title, subtitle: text.subtitle, status, initial: state.profiller, save }} />;
};

export default WhatsappNotifications;
