export type CountingTick = {
  ts: number;
  inVal: number;
  outVal: number;
  motor: number;
  minibus: number;
  bus: number;
  truck: number;
  total: number;
};

export const COUNTING_TICK_MAX_MS = 24 * 60 * 60 * 1000;

function num(row: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value) && value !== 0) return value;
  }
  for (const key of keys) {
    const value = Number(row[key]);
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

export function normalizeCountingPayload(payload: unknown): Array<Record<string, unknown>> | null {
  if (!payload) return null;
  if (Array.isArray(payload)) {
    return payload.filter((row) => row && typeof row === 'object') as Array<Record<string, unknown>>;
  }
  if (typeof payload !== 'object') return null;
  const row = payload as Record<string, unknown>;
  const nested = [row.data, row.rows, row.counting, row.list, row.items, row.payload];
  for (const value of nested) {
    const fromNested = normalizeCountingPayload(value);
    if (fromNested?.length) return fromNested;
  }
  if (
    'motor' in row ||
    'total' in row ||
    'minibus' in row ||
    'truck' in row ||
    'bus' in row ||
    'in' in row ||
    'out' in row
  ) {
    return [row];
  }
  return null;
}

export function rowVehicleTotal(row: Record<string, unknown>): number {
  const parts = num(row, 'motor') + num(row, 'minibus', 'mobil') + num(row, 'bus') + num(row, 'truck', 'truk');
  const total = num(row, 'total');
  return total || parts;
}

export function rowInOut(row: Record<string, unknown>): { inVal: number; outVal: number } {
  const total = rowVehicleTotal(row);
  const inVal = num(row, 'in', 'masuk', 'IN');
  const outVal = num(row, 'out', 'keluar', 'OUT');
  if (inVal || outVal) return { inVal, outVal };
  const dir = String(row.status_cctv || row.arah || row.direction || '').trim().toUpperCase();
  if (dir === 'IN') return { inVal: total, outVal: 0 };
  if (dir === 'OUT') return { inVal: 0, outVal: total };
  const inPart = Math.round(total * 0.51);
  return { inVal: inPart, outVal: Math.max(0, total - inPart) };
}

export function totalsFromRows(rows: Array<Record<string, unknown>>): CountingTick {
  const next: CountingTick = {
    ts: Date.now(),
    inVal: 0,
    outVal: 0,
    motor: 0,
    minibus: 0,
    bus: 0,
    truck: 0,
    total: 0,
  };
  for (const row of rows) {
    next.motor += num(row, 'motor');
    next.minibus += num(row, 'minibus', 'mobil');
    next.bus += num(row, 'bus');
    next.truck += num(row, 'truck', 'truk');
    const flow = rowInOut(row);
    next.inVal += flow.inVal;
    next.outVal += flow.outVal;
  }
  next.total = next.motor + next.minibus + next.bus + next.truck || next.inVal + next.outVal;
  return next;
}

export function flowFromSnapshot(curr: CountingTick, prev: CountingTick | null): CountingTick {
  if (!prev) {
    return { ...curr, inVal: 0, outVal: 0, motor: 0, minibus: 0, bus: 0, truck: 0, total: 0 };
  }
  const delta = (key: keyof Omit<CountingTick, 'ts'>) => {
    const diff = curr[key] - prev[key];
    return diff >= 0 ? diff : curr[key];
  };
  return {
    ts: curr.ts,
    inVal: delta('inVal'),
    outVal: delta('outVal'),
    motor: delta('motor'),
    minibus: delta('minibus'),
    bus: delta('bus'),
    truck: delta('truck'),
    total: delta('total'),
  };
}

export function mergeCountingRows(
  prev: Array<Record<string, unknown>>,
  incoming: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  if (incoming.length === 0) return prev;
  if (incoming.length > 1 || prev.length === 0) return incoming;
  const row = incoming[0];
  const id = String(row.id_datacctv || row.id_cctv || row.id || row.nama_cctv || row.nama_titik || '');
  if (!id) return incoming;
  const idx = prev.findIndex(
    (item) => String(item.id_datacctv || item.id_cctv || item.id || item.nama_cctv || item.nama_titik || '') === id,
  );
  if (idx < 0) return [...prev, row];
  const next = prev.slice();
  next[idx] = { ...prev[idx], ...row };
  return next;
}

export function trimTicks(ticks: CountingTick[], now = Date.now(), maxAge = COUNTING_TICK_MAX_MS): CountingTick[] {
  const minTs = now - maxAge;
  if (ticks.length === 0 || ticks[0].ts >= minTs) return ticks;
  return ticks.filter((tick) => tick.ts >= minTs);
}
