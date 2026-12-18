import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Bill, Transaction } from '../lib/api';
import { formatCents, formatDate, formatMonthLong, formatMonthShort, shiftMonth } from '../lib/format';
import { colors, radius, space } from '../theme';
import { Badge, Money } from './ui';

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <View style={styles.monthPicker}>
      <Pressable accessibilityLabel="Mês anterior" onPress={() => onChange(shiftMonth(month, -1))} style={styles.arrow}>
        <Feather name="chevron-left" size={22} color={colors.primary} />
      </Pressable>
      <Text style={styles.monthText}>{formatMonthLong(month)}</Text>
      <Pressable accessibilityLabel="Próximo mês" onPress={() => onChange(shiftMonth(month, 1))} style={styles.arrow}>
        <Feather name="chevron-right" size={22} color={colors.primary} />
      </Pressable>
    </View>
  );
}

export function TransactionItem({ t, onPress }: { t: Transaction; onPress?: () => void }) {
  const isIncome = t.kind === 'income';
  const where = t.cardName ? `💳 ${t.cardName}` : t.accountName ?? '';
  const label = t.kind === 'invoice_payment' ? 'Pagamento de fatura' : t.categoryName ?? 'Sem categoria';
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}>
      <View style={[styles.catDot, { backgroundColor: t.categoryColor ?? (isIncome ? colors.income : '#94A3B8') }]} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.itemTitle} numberOfLines={1}>
          {t.description}
        </Text>
        <Text style={styles.itemMeta} numberOfLines={1}>
          {formatDate(t.date)} · {label}
          {where ? ` · ${where}` : ''}
        </Text>
        {t.status === 'pending' ? <Badge text="Pendente" tone="warning" /> : null}
      </View>
      <Money cents={t.amountCents} tone={isIncome ? 'income' : 'expense'} signed size={15} />
    </Pressable>
  );
}

export function BillItem({ b, onPress }: { b: Bill; onPress?: () => void }) {
  const receivable = b.kind === 'receivable';
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.item, pressed && { opacity: 0.7 }]}>
      <Feather
        name={receivable ? 'arrow-down-left' : 'arrow-up-right'}
        size={18}
        color={receivable ? colors.income : colors.expense}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.itemTitle} numberOfLines={1}>
          {b.description}
        </Text>
        <Text style={styles.itemMeta}>Vence em {formatDate(b.dueDate)}</Text>
        {b.status === 'paid' ? (
          <Badge text={receivable ? 'Recebida' : 'Paga'} tone="success" />
        ) : b.status === 'canceled' ? (
          <Badge text="Cancelada" />
        ) : b.overdue ? (
          <Badge text="Vencida" tone="danger" />
        ) : null}
      </View>
      <Money cents={b.amountCents} tone={receivable ? 'income' : 'expense'} size={15} />
    </Pressable>
  );
}

/** Gráfico de barras simples: receitas x despesas dos últimos meses. */
export function IncomeExpenseChart({
  series,
}: {
  series: { month: string; incomeCents: number; expenseCents: number }[];
}) {
  const max = Math.max(1, ...series.flatMap((s) => [s.incomeCents, s.expenseCents]));
  const H = 120;
  return (
    <View>
      <View style={styles.chart}>
        {series.map((s) => (
          <View key={s.month} style={styles.chartCol} accessible accessibilityLabel={`${formatMonthShort(s.month)}: receitas ${formatCents(s.incomeCents)}, despesas ${formatCents(s.expenseCents)}`}>
            <View style={[styles.chartBars, { height: H }]}>
              <View style={[styles.bar, { height: (s.incomeCents / max) * H, backgroundColor: colors.income }]} />
              <View style={[styles.bar, { height: (s.expenseCents / max) * H, backgroundColor: colors.expense }]} />
            </View>
            <Text style={styles.chartLabel}>{formatMonthShort(s.month)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={[styles.legendDot, { backgroundColor: colors.income }]} />
        <Text style={styles.itemMeta}>Receitas</Text>
        <View style={[styles.legendDot, { backgroundColor: colors.expense, marginLeft: space.md }]} />
        <Text style={styles.itemMeta}>Despesas</Text>
      </View>
    </View>
  );
}

/** Despesas por categoria em barras horizontais. */
export function CategoryBreakdown({ items }: { items: { name: string; color: string; totalCents: number }[] }) {
  const total = items.reduce((s, i) => s + i.totalCents, 0) || 1;
  return (
    <View style={{ gap: space.md }}>
      {items.slice(0, 6).map((i) => {
        const pct = (i.totalCents / total) * 100;
        return (
          <View key={i.name}>
            <View style={styles.catRow}>
              <Text style={styles.itemTitle} numberOfLines={1}>
                {i.name}
              </Text>
              <Text style={styles.itemMeta}>
                {formatCents(i.totalCents)} · {pct.toFixed(0)}%
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: i.color }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function ProgressBar({ value, color = colors.primary }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  monthPicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.md },
  arrow: { padding: space.sm },
  monthText: { fontSize: 17, fontWeight: '700', color: colors.text },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  catDot: { width: 10, height: 10, borderRadius: 5 },
  itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text, flexShrink: 1 },
  itemMeta: { fontSize: 13, color: colors.textMuted },
  chart: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  chartCol: { alignItems: 'center', flex: 1 },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 10, borderTopLeftRadius: 3, borderTopRightRadius: 3, minHeight: 1 },
  chartLabel: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md, justifyContent: 'center' },
  legendDot: { width: 10, height: 10, borderRadius: 2 },
  catRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: space.sm },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill },
});
