import { addMonths, dateInMonth, formatIsoDate, parseIsoDate, type IsoDate } from './dates.js';

export interface InvoiceCycle {
  /** YYYY-MM-01 */
  referenceMonth: IsoDate;
  closingDate: IsoDate;
  dueDate: IsoDate;
}

/** Ciclo da fatura de um mês de referência. */
export function cycleForMonth(referenceMonth: IsoDate, closingDay: number, dueDay: number): InvoiceCycle {
  const { year, month } = parseIsoDate(referenceMonth);
  const closingDate = dateInMonth(year, month, closingDay);
  // Se o vencimento é depois do fechamento, vence no mesmo mês; senão, no mês seguinte.
  const dueBase = dueDay > closingDay ? referenceMonth : addMonths(formatIsoDate(year, month, 1), 1);
  const due = parseIsoDate(dueBase);
  return {
    referenceMonth: formatIsoDate(year, month, 1),
    closingDate,
    dueDate: dateInMonth(due.year, due.month, dueDay),
  };
}

/**
 * Em qual fatura cai uma compra feita em `purchaseDate`.
 * Convenção dos bancos brasileiros: compras feitas NO dia do fechamento ou depois
 * entram na fatura seguinte ("melhor dia de compra").
 */
export function cycleForPurchase(purchaseDate: IsoDate, closingDay: number, dueDay: number): InvoiceCycle {
  const { year, month } = parseIsoDate(purchaseDate);
  const sameMonth = cycleForMonth(formatIsoDate(year, month, 1), closingDay, dueDay);
  if (purchaseDate < sameMonth.closingDate) return sameMonth;
  return cycleForMonth(addMonths(formatIsoDate(year, month, 1), 1), closingDay, dueDay);
}
