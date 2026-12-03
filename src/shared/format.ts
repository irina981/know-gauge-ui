import dayjs from 'dayjs';

export function formatDateTime(value?: string | null): string {
  return value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '—';
}

export function formatBytes(bytes?: number | null): string {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** "2m 05s" between two timestamps, or undefined if either is missing. */
export function formatDuration(from?: string | null, to?: string | null): string | undefined {
  if (!from || !to) return undefined;
  const seconds = Math.max(0, dayjs(to).diff(dayjs(from), 'second'));
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

const usdFormat = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

/** Dollars with cents; amounts below a cent are shown as "< $0.01" rather than $0.00. */
export function formatUsd(value: number): string {
  return value > 0 && value < 0.01 ? '< ' + usdFormat.format(0.01) : usdFormat.format(value);
}

/** File name without extension, used as the default document title. */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}
