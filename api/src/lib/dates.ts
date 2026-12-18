/**
 * Utilitários de datas de negócio no formato YYYY-MM-DD, sem fuso horário
 * (evita o clássico bug de "voltar um dia" ao converter para Date em UTC).
 */

export type IsoDate = string; // YYYY-MM-DD

export function parseIsoDate(value: IsoDate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new Error(`Data inválida: ${value}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatIsoDate(year: number, month: number, day: number): IsoDate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Soma meses mantendo o dia, limitado ao último dia do mês (31/01 + 1 mês = 28 ou 29/02). */
export function addMonths(value: IsoDate, months: number): IsoDate {
  const { year, month, day } = parseIsoDate(value);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return formatIsoDate(y, m, Math.min(day, daysInMonth(y, m)));
}

/** Data com o dia ajustado ao tamanho do mês (dia 31 em fevereiro vira 28/29). */
export function dateInMonth(year: number, month: number, day: number): IsoDate {
  return formatIsoDate(year, month, Math.min(day, daysInMonth(year, month)));
}

export function monthStart(value: IsoDate): IsoDate {
  const { year, month } = parseIsoDate(value);
  return formatIsoDate(year, month, 1);
}

export function monthEnd(value: IsoDate): IsoDate {
  const { year, month } = parseIsoDate(value);
  return formatIsoDate(year, month, daysInMonth(year, month));
}

/** Hoje no fuso de São Paulo (as datas de negócio do app são brasileiras). */
export function todayIso(timeZone = 'America/Sao_Paulo'): IsoDate {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(),
  );
}

export function addDays(value: IsoDate, days: number): IsoDate {
  const { year, month, day } = parseIsoDate(value);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
