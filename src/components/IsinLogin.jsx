import React, { useState } from 'react';
import { login } from '../utils/isinApi';

/** Şifre kutusu. text: { title, hint, password, enter, wait } · errorText(kod) → yazı */
const IsinLogin = ({ text, errorText, onDone, error: first = '' }) => {
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(first);

    const submit = async (event) => {
        event.preventDefault();
        if (!password || busy) return;
        setBusy(true);
        setError('');
        try {
            await login(password);
            onDone();
        } catch (err) {
            setError(err.code || 'baglanti');
            setBusy(false);
        }
    };

    return (
        <form className="isin-login" onSubmit={submit}>
            <h3>🔒 {text.title}</h3>
            {text.hint && <p>{text.hint}</p>}
            <div>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={text.password}
                    aria-label={text.password} autoComplete="current-password" maxLength={200} />
                <button type="submit" disabled={busy || !password}>{busy ? text.wait : text.enter}</button>
            </div>
            {error && <p className="isin-login-error" role="alert">{errorText(error)}</p>}
        </form>
    );
};

export default IsinLogin;
