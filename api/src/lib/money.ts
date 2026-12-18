/**
 * Divide um valor em centavos em N parcelas inteiras.
 * A diferença de arredondamento vai para a primeira parcela, de modo que a soma
 * das parcelas é sempre exatamente igual ao total.
 *   splitInstallments(10000, 3) → [3334, 3333, 3333]
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) throw new Error('Total inválido');
  if (!Number.isInteger(count) || count < 1) throw new Error('Número de parcelas inválido');
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, i) => (i === 0 ? base + remainder : base));
}
