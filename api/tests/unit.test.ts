import { describe, expect, it } from 'vitest';
import { addMonths } from '../src/lib/dates.js';
import { cycleForMonth, cycleForPurchase } from '../src/lib/invoice-cycle.js';
import { splitInstallments } from '../src/lib/money.js';

describe('splitInstallments', () => {
  it('a soma das parcelas é exatamente o total', () => {
    for (const [total, n] of [
      [10000, 3],
      [1, 1],
      [99999, 7],
      [100, 12],
    ]) {
      const parts = splitInstallments(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('o resto do arredondamento vai para a primeira parcela', () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it('recusa valores inválidos', () => {
    expect(() => splitInstallments(0, 2)).toThrow();
    expect(() => splitInstallments(100, 0)).toThrow();
    expect(() => splitInstallments(10.5, 2)).toThrow();
  });
});

describe('addMonths', () => {
  it('ajusta o fim do mês', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-03-10', -3)).toBe('2025-12-10');
  });
});

describe('ciclo da fatura', () => {
  it('compra antes do fechamento cai na fatura do mês', () => {
    expect(cycleForPurchase('2026-12-05', 10, 20)).toEqual({
      referenceMonth: '2026-12-01',
      closingDate: '2026-12-10',
      dueDate: '2026-12-20',
    });
  });

  it('compra no dia do fechamento ou depois cai na fatura seguinte', () => {
    expect(cycleForPurchase('2026-12-10', 10, 20).referenceMonth).toBe('2027-01-01');
    expect(cycleForPurchase('2026-12-28', 10, 20).referenceMonth).toBe('2027-01-01');
  });

  it('vencimento antes do fechamento vence no mês seguinte', () => {
    expect(cycleForMonth('2026-12-01', 25, 5)).toEqual({
      referenceMonth: '2026-12-01',
      closingDate: '2026-12-25',
      dueDate: '2027-01-05',
    });
  });

  it('fechamento no dia 31 em fevereiro usa o último dia do mês', () => {
    expect(cycleForMonth('2027-02-01', 31, 10).closingDate).toBe('2027-02-28');
  });
});
