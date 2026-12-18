const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 → "R$ 1.234,56" */
export const formatCents = (cents: number) => brl.format((cents ?? 0) / 100);

/**
 * Converte o que a pessoa digitou em centavos inteiros.
 * Aceita "1.234,56", "1234,56", "1234.56", "1234", "R$ 12,3". Retorna null se inválido.
 */
export function parseMoneyToCents(input: string): number | null {
  let s = input.replace(/[R$\s]/g, '').trim();
  if (!s) return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if ((s.match(/\./g) ?? []).length > 1 || /\.\d{3}$/.test(s)) {
    // "1.234" ou "1.234.567": pontos como separador de milhar
    s = s.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [int, dec = ''] = s.split('.');
  return Number(int) * 100 + Number((dec + '00').slice(0, 2));
}

/** Centavos → texto para preencher um campo de edição: 123456 → "1234,56" */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** "2026-12-18" → "18/12/2026" */
export function formatDate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

/** "2026-12" → "dez/26" */
export function formatMonthShort(ym: string) {
  const [y, m] = ym.split('-');
  return `${MONTHS[Number(m) - 1]}/${y.slice(2)}`;
}

/** "2026-12" → "Dezembro de 2026" */
export function formatMonthLong(ym: string) {
  const [y, m] = ym.split('-');
  return `${MONTHS_LONG[Number(m) - 1]} de ${y}`;
}

/** Data de hoje no fuso local, AAAA-MM-DD. */
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split('-').map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}
