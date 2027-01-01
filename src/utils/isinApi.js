// src/utils/isinApi.js
// Şifreli ışın takibinin bot adresleri (twcu_isin.py). Şifreyi bot denetler; burada yalnız verdiği jeton durur.

import storage from './storage';
import { API_BASE } from './twApi';

const ROOT = API_BASE.replace(/\/api$/, '/isin');
const KEY = 'isin_jeton';

/** Botun hata sözcüğü code alanındadır; bota ulaşılamadıysa 'baglanti'. */
export class IsinError extends Error {
    constructor(code) {
        super(code);
        this.code = code;
    }
}

export const hasSession = () => (storage.get(KEY, null)?.son || 0) > Date.now() / 1000;
const forget = () => storage.set(KEY, null);

export const callIsin = async (path, body) => {
    let res, json;
    try {
        res = await fetch(ROOT + path, {
            method: body ? 'POST' : 'GET',
            headers: {
                'ngrok-skip-browser-warning': 'true',
                'X-Isin': storage.get(KEY, null)?.jeton || '',
                ...(body && { 'Content-Type': 'application/json' }),
            },
            body: body && JSON.stringify(body),
            signal: AbortSignal.timeout(60000),
        });
        json = await res.json();
    } catch {
        throw new IsinError('baglanti');        // bot kapalı ya da bu sayfayı tanımayan eski sürüm
    }
    if (!res.ok) {
        if (res.status === 401) forget();
        throw new IsinError(json.hata || 'baglanti');
    }
    return json;
};

export const login = async (password) => storage.set(KEY, await callIsin('/giris', { sifre: password }));

export const logout = async () => {
    await callIsin('/cikis', {}).catch(() => {});
    forget();
};
