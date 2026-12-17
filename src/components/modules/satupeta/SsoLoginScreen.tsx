import React, { useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { BTN_PRIMARY, INPUT_CLS, PANEL_BG } from './panelTheme';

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
    <div
      className="relative flex min-h-screen w-full items-center justify-center overflow-y-auto px-4 py-8 font-['Roboto_Condensed',Roboto,sans-serif] text-[#f5f8ff]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 20% 20%, rgba(21, 148, 230, 0.25), transparent 45%), radial-gradient(circle at 80% 75%, rgba(255, 198, 27, 0.14), transparent 45%), linear-gradient(172deg, rgb(2, 12, 34) 0%, rgb(4, 29, 66) 52%, rgb(5, 44, 101) 100%)',
      }}
    >
      {/* Smart City grid & skyline background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(56, 189, 248, 0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.22) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(circle at center, black 40%, transparent 90%)',
          }}
        />
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 h-[38vh] min-h-[200px] w-full opacity-45"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cityGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0f4c8a" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#020c22" stopOpacity="0.98" />
            </linearGradient>
          </defs>
          <path
            fill="url(#cityGrad)"
            d="M0,260 L0,190 L45,190 L45,150 L95,150 L95,210 L135,210 L135,115 L195,115 L195,175 L235,175 L235,95 L290,95 L290,200 L340,200 L340,130 L405,130 L405,220 L455,220 L455,80 L515,80 L515,165 L565,165 L565,140 L635,140 L635,210 L690,210 L690,65 L755,65 L755,180 L810,180 L810,120 L875,120 L875,195 L930,195 L930,90 L995,90 L995,170 L1055,170 L1055,135 L1125,135 L1125,205 L1180,205 L1180,105 L1245,105 L1245,185 L1305,185 L1305,145 L1375,145 L1375,200 L1440,200 L1440,320 L0,320 Z"
          />
          <path
            d="M0,255 Q360,225 720,255 T1440,255"
            fill="none"
            stroke="#38bdf8"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          <path
            d="M0,275 Q360,248 720,275 T1440,275"
            fill="none"
            stroke="#ffc61b"
            strokeOpacity="0.35"
            strokeWidth="1.5"
            strokeDasharray="8 6"
          />
        </svg>
      </div>

      {/* Responsive Container */}
      <div className="relative z-10 flex w-full max-w-[430px] items-center justify-center">
        {/* Login Card */}
        <form
          onSubmit={handleSubmit}
          className="mx-auto w-full max-w-[430px] rounded-2xl border border-[#1594e6] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-md sm:p-6"
          style={{ backgroundImage: PANEL_BG }}
        >
          <div className="mb-5 flex items-center gap-3 border-b border-[#1594e6]/35 pb-4">
            <div className="relative h-[54px] w-[66px] shrink-0 overflow-hidden">
              <img
                src="/figma-tmc/72e2543261caac04.png"
                alt="Lambang Korlantas"
                className="pointer-events-none absolute h-[1254.67%] max-w-none left-[-76.67%] top-[-17.33%] w-[1857.78%]"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[19px] font-bold tracking-wide text-[#f5f8ff] sm:text-[21px]">
                KORLANTAS POLRI
              </p>
              <p className="truncate text-[14px] font-semibold text-[#ffc61b]">
                Traffic Monitoring Center · SSO
              </p>
            </div>
          </div>

          {error ? (
            <div className="mb-4 rounded-lg border border-[#ff6b64]/60 bg-[#521622]/85 px-3 py-2 text-[12.5px] text-[#ffd1ce]">
              {error}
            </div>
          ) : null}

          <div className="flex flex-col gap-3.5">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#b4d6f4]">Username / NRP</label>
              <input
                type="text"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username atau NRP"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-[#b4d6f4]">Password</label>
              <input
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
            className={`mt-5 w-full rounded-xl py-2.5 text-[14.5px] font-bold shadow disabled:opacity-60 ${BTN_PRIMARY}`}
          >
            {loading ? 'Memverifikasi SSO...' : 'Masuk dengan Akun SM-Lite'}
          </button>
        </form>
      </div>
    </div>
  );
};
