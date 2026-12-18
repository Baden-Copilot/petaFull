import { api } from '../../api/client';
import { vehicleGlyphHtml, type VehicleKind } from './vehicleGlyph';

function escHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function cctvIcon(name: 'camera' | 'chart' | 'video' | 'pin') {
  const body: Record<typeof name, string> = {
    camera: '<path d="M4 8.5h3.1L8.8 6h6.4l1.7 2.5H20a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5z"/><circle cx="12" cy="13.5" r="2.7"/>',
    chart: '<path d="M4 19.5V5"/><path d="M4 19.5h16"/><path d="M8 16v-3.5"/><path d="M12 16V8.5"/><path d="M16 16v-5"/>',
    video: '<rect x="3" y="7" width="12" height="10" rx="1.6"/><path d="M15 11l6-3v8l-6-3"/>',
    pin: '<path d="M12 21s5.5-4.8 5.5-9.2a5.5 5.5 0 1 0-11 0C6.5 16.2 12 21 12 21z"/><circle cx="12" cy="11.6" r="1.8"/>',
  };
  return `<span class="cctv-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${body[name]}</svg></span>`;
}

export function cctvModeButtons() {
  return `
    <div class="cctv-shot" hidden></div>
    <div class="cctv-actions">
      <button type="button" class="cctv-choice" data-mode="stream">${cctvIcon('video')}Streaming</button>
      <button type="button" class="cctv-choice" data-mode="data">${cctvIcon('chart')}Data</button>
    </div>
    <div class="cctv-count" hidden></div>
  `;
}

export function countHtml(hitungan: {
  namaCctv?: string;
  motor: number;
  minibus: number;
  bus: number;
  truck: number;
  total: number;
  tanggal: string;
  jam: string;
} | null) {
  const title = `<div class="cctv-count-title">${cctvIcon('chart')}Hasil hitungan</div>`;
  if (!hitungan) return `${title}<div class="cctv-note">Belum ada hitungan kamera ini.</div>`;
  const fmt = (value: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value);
  const when = [hitungan.tanggal, hitungan.jam].filter(Boolean).join(' ');
  const nama = hitungan.namaCctv ? `<div class="cctv-fact">${cctvIcon('pin')}<span>${escHtml(hitungan.namaCctv)}</span></div>` : '';

  const rows: Array<{ kind: VehicleKind; label: string; value: number; color: string }> = [
    { kind: 'motor', label: 'Motor', value: Number(hitungan.motor || 0), color: '#ffc61b' },
    { kind: 'mobil', label: 'Mobil', value: Number(hitungan.minibus || 0), color: '#0ea5e9' },
    { kind: 'bus', label: 'Bus', value: Number(hitungan.bus || 0), color: '#a855f7' },
    { kind: 'truk', label: 'Truk', value: Number(hitungan.truck || 0), color: '#0be977' },
  ];
  const sum = rows.reduce((acc, r) => acc + r.value, 0);
  const totalVal = Number(hitungan.total || sum);
  const denom = Math.max(1, sum);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const arcs = rows
    .map((r) => {
      const len = sum > 0 ? (r.value / denom) * circumference : 0;
      const circle = `<circle cx="44" cy="44" r="${radius}" fill="none" stroke="${r.color}" stroke-width="11" stroke-dasharray="${len} ${circumference - len}" stroke-dashoffset="${-offset}" />`;
      offset += len;
      return circle;
    })
    .join('');

  const legend = rows
    .map((r) => {
      const pct = sum > 0 ? Math.round((r.value / denom) * 100) : 0;
      return `
        <div style="display:flex;align-items:center;gap:6px;font-size:11.5px;line-height:1.25;">
          <span style="width:8px;height:8px;border-radius:999px;background:${r.color};flex-shrink:0;"></span>
          <span style="flex:1;min-width:0;opacity:0.9;">${r.label}</span>
          <span style="font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;">${fmt(r.value)} <span style="opacity:0.65;font-weight:500;">(${pct}%)</span></span>
        </div>
      `;
    })
    .join('');

  return `
    ${title}
    ${nama}
    <div style="display:flex;align-items:center;gap:10px;margin-top:6px;padding:6px 4px;">
      <div style="position:relative;width:88px;height:88px;flex-shrink:0;">
        <svg viewBox="0 0 88 88" style="width:100%;height:100%;transform:rotate(-90deg);">
          <circle cx="44" cy="44" r="${radius}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="11" />
          ${arcs}
        </svg>
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;text-align:center;">
          <span style="font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;">${fmt(totalVal)}</span>
          <span style="font-size:9.5px;opacity:0.7;">Total</span>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;flex:1;min-width:0;">
        ${legend}
      </div>
    </div>
    ${when ? `<div class="cctv-count-time">${escHtml(when)}</div>` : ''}
  `;
}

function concatBytes(left: Uint8Array, right: Uint8Array) {
  const out = new Uint8Array(left.length + right.length);
  out.set(left, 0);
  out.set(right, left.length);
  return out;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function attachCctvLive(shot: HTMLElement, cameraId: string, onResize?: () => void, streamUrl?: string): () => void {
  if (streamUrl && /\/embed\//i.test(streamUrl)) {
    const iframe = document.createElement('iframe');
    iframe.src = streamUrl;
    iframe.title = 'CCTV Live';
    iframe.style.cssText = 'display:block;width:100%;height:150px;border:0;border-radius:6px;';
    iframe.allow = 'autoplay; fullscreen';
    iframe.allowFullscreen = true;
    shot.classList.add('cctv-shot-live');
    shot.replaceChildren(iframe);
    onResize?.();
    return () => {
      shot.replaceChildren();
    };
  }
  const ctrl = new AbortController();
  let cancel = false;
  let shownUrl = '';
  let loadingUrl = '';
  let generation = 0;
  let raf = 0;
  let pending: Uint8Array | null = null;
  const img = document.createElement('img');
  img.alt = 'Hasil kamera';
  img.style.cssText = 'display:block;width:100%;height:132px;max-width:100%;object-fit:cover;opacity:0;';
  const note = document.createElement('span');
  note.textContent = 'Menyambungkan stream...';
  shot.classList.remove('cctv-shot-live');
  shot.replaceChildren(img, note);
  onResize?.();
  const say = (text: string) => {
    if (note.textContent === text) return;
    note.textContent = text;
    onResize?.();
  };
  const reveal = (firstFrame: boolean) => {
    note.style.display = 'none';
    img.style.opacity = '1';
    shot.classList.add('cctv-shot-live');
    if (firstFrame) onResize?.();
  };
  const showSrc = (src: string, blob = false) => {
    const token = ++generation;
    const firstFrame = !shot.classList.contains('cctv-shot-live');
    if (blob) {
      if (loadingUrl && loadingUrl !== shownUrl) URL.revokeObjectURL(loadingUrl);
      loadingUrl = src;
    }
    const done = () => {
      if (token !== generation || cancel) return;
      if (blob) {
        if (shownUrl && shownUrl !== src) URL.revokeObjectURL(shownUrl);
        shownUrl = src;
        loadingUrl = '';
      }
      reveal(firstFrame);
    };
    img.onload = done;
    img.src = src;
    if (typeof img.decode === 'function') void img.decode().then(done).catch(() => undefined);
  };
  const paint = (bytes: Uint8Array) => {
    if (cancel) return;
    const copy = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copy).set(bytes);
    const next = URL.createObjectURL(new Blob([copy], { type: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }));
    showSrc(next, true);
  };
  const schedule = (bytes: Uint8Array) => {
    pending = bytes;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const frame = pending;
      pending = null;
      if (frame) paint(frame);
    });
  };
  void api.cctvHasil(cameraId).then((hasil) => {
    if (cancel || generation > 0) return;
    if (hasil.image) {
      showSrc(hasil.image);
      return;
    }
    if (hasil.note) say(hasil.note);
  }).catch(() => undefined);
  const stop = () => {
    cancel = true;
    ctrl.abort();
    if (raf) cancelAnimationFrame(raf);
    if (shownUrl) URL.revokeObjectURL(shownUrl);
    if (loadingUrl && loadingUrl !== shownUrl) URL.revokeObjectURL(loadingUrl);
  };
  const run = async () => {
    while (!cancel) {
      try {
        const res = await api.cctvLive(cameraId, ctrl.signal);
        if (cancel) return;
        if (res.status === 401) return;
        const type = res.headers.get('content-type') || '';
        if (!res.ok) {
          const body = await res.json().catch(() => ({} as { error?: string }));
          if (!cancel) say(body.error || 'Gambar kamera belum tersedia.');
          return;
        }
        if (type.includes('json')) {
          const body = await res.json().catch(() => ({} as { note?: string }));
          if (!cancel) say(body.note || 'Belum ada gambar kamera.');
          return;
        }
        if (!res.body) {
          await sleep(600);
          continue;
        }
        const reader = res.body.getReader();
        let buf = new Uint8Array(0);
        while (!cancel) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buf = concatBytes(buf, chunk.value);
          while (buf.length >= 4) {
            const len = (buf[0] << 24) | (buf[1] << 16) | (buf[2] << 8) | buf[3];
            if (len < 80 || len > 1_500_000) {
              buf = new Uint8Array(0);
              break;
            }
            if (buf.length < 4 + len) break;
            schedule(buf.slice(4, 4 + len));
            buf = buf.slice(4 + len);
          }
        }
      } catch {
        if (cancel || ctrl.signal.aborted) return;
      }
      if (!cancel) await sleep(600);
    }
  };
  void run();
  return stop;
}
