import React from 'react';

export type VehicleKind = 'motor' | 'mobil' | 'bus' | 'truk';

export const VEHICLE_LABEL: Record<VehicleKind, string> = {
  motor: 'Motor',
  mobil: 'Mobil',
  bus: 'Bus',
  truk: 'Truk',
};

/** Gambar garis tiap jenis, dipakai popup peta dan tabel audit. */
const VEHICLE_SVG: Record<VehicleKind, string> = {
  motor: '<circle cx="6" cy="17" r="2.35"/><circle cx="18" cy="17" r="2.35"/><path d="M8.2 17 11 11h3.1L16 17"/><path d="M11 11 9.2 7.8H12.4"/><path d="M14.1 11 16.5 7.8H19.4"/><path d="M12.5 11.2 13.7 14.2"/>',
  mobil: '<path d="M4 15.4h16"/><path d="M6.1 15.4 7.8 11a1.5 1.5 0 0 1 1.4-.9h5.6a1.5 1.5 0 0 1 1.4 1l1.8 4.3"/><path d="M9.1 11.3h5.4l.7 2.4H8.5z"/><circle cx="8" cy="16.7" r="1.65"/><circle cx="16" cy="16.7" r="1.65"/>',
  bus: '<rect x="4" y="4.2" width="16" height="11.2" rx="1.5"/><path d="M4 9.6h16"/><path d="M8.2 4.2v5.4"/><path d="M12 4.2v5.4"/><path d="M15.8 4.2v5.4"/><circle cx="8" cy="17.3" r="1.55"/><circle cx="16" cy="17.3" r="1.55"/>',
  truk: '<path d="M3 7.6h9.2V15H3z"/><path d="M12.2 10.6H17l3 2.8V15h-7.8z"/><path d="M15 10.8v2.6h3.2"/><circle cx="6.6" cy="17.2" r="1.55"/><circle cx="17.2" cy="17.2" r="1.55"/>',
};

export function vehicleGlyphHtml(kind: VehicleKind) {
  return `<span class="cctv-ico cctv-vehicle ${kind}" title="${VEHICLE_LABEL[kind]}" aria-hidden="true"><svg viewBox="0 0 24 24">${VEHICLE_SVG[kind]}</svg></span>`;
}

export const VehicleGlyph: React.FC<{ kind: VehicleKind; className?: string }> = ({ kind, className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 24 24"
    className={`cctv-vehicle ${kind} ${className}`}
    aria-hidden
    dangerouslySetInnerHTML={{ __html: VEHICLE_SVG[kind] }}
  />
);
