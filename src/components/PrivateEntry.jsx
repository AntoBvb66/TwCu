import React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { hasSession } from '../utils/isinApi';
import IsinLogin from './IsinLogin';

/** Yalnız bot sahibinin girdiği sayfanın kapısı; şifreyi bot denetler. Bütün özel sayfalar aynı şifreyle açılır. */
const PrivateEntry = ({ to, title }) => {
    const { t } = useTranslation('translation', { keyPrefix: 'mapAnalysis.private' });
    const navigate = useNavigate();
    const open = () => navigate(to);
    return hasSession() ? (
        <div className="isin-login"><h3>🔒 {title || t('title')}</h3><div><button type="button" onClick={open}>{t('open')}</button></div></div>
    ) : (
        <IsinLogin text={{ title: title || t('title'), password: t('password'), enter: t('enter'), wait: '…' }} onDone={open}
            errorText={(code) => t({ yanlis: 'wrong', bekle: 'tooMany' }[code] || 'offline')} />
    );
};

export default PrivateEntry;
