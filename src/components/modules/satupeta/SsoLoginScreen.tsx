import React, { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { BTN_PRIMARY, INPUT_CLS } from './panelTheme';

export const SsoLoginScreen: React.FC = () => {
  const { login } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Masukkan username / NRP dan password.');
      return;
    }
    setLoading(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center overflow-y-auto bg-[#031536] px-4 py-8 font-['Roboto_Condensed',Roboto,sans-serif] text-[#f5f8ff]">
      {/* Responsive Container */}
      <div className="relative z-10 flex w-full max-w-[430px] items-center justify-center">
        {/* Login Card */}
        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-[430px] rounded-xl border border-[#1594e6] bg-[#062452] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.6)] sm:p-6"
        >
          <div className="mb-5 flex items-center border-b border-[#1594e6]/35 pb-4">
            <div className="min-w-0">
              <h1 className="truncate text-[19px] font-bold tracking-wide text-[#f5f8ff] sm:text-[21px]">
                SATU PETA
              </h1>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-[#ff6b64]/60 bg-[#521622] px-3 py-2 text-[12.5px] text-[#ffd1ce]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-col gap-3.5">
            <div>
              <label htmlFor="sso-username" className="mb-1 block text-[12px] font-semibold text-[#b4d6f4]">
                Username / NRP
              </label>
              <input
                id="sso-username"
                type="text"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username atau NRP"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="sso-password" className="mb-1 block text-[12px] font-semibold text-[#b4d6f4]">
                Password
              </label>
              <input
                id="sso-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className={INPUT_CLS}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`mt-5 w-full rounded-lg py-2.5 text-[14.5px] font-bold shadow disabled:opacity-60 ${BTN_PRIMARY}`}
          >
            {loading ? 'Memverifikasi SSO...' : 'Masuk dengan Akun SM-Lite'}
          </button>
        </form>
      </div>
    </main>
  );
};
