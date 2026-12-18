import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ProgressBar } from '../../../components/finance';
import { Badge, Body, Button, Card, Empty, ErrorBox, Loading, Money, Row, Screen } from '../../../components/ui';
import type { Card as CardT } from '../../../lib/api';
import { formatCents, formatDate, formatMonthLong } from '../../../lib/format';
import { useFetch } from '../../../lib/use-fetch';
import { colors, radius, space } from '../../../theme';

export default function Cards() {
  const { data, error, reload } = useFetch<CardT[]>('/cards');

  return (
    <Screen>
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty
          title="Nenhum cartão cadastrado"
          text="Cadastre seu cartão de crédito para acompanhar faturas e limite."
          action={<Button title="Cadastrar cartão" onPress={() => router.push('/novo-cartao')} />}
        />
      ) : (
        <>
          {data.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => c.currentInvoice.id && router.push(`/fatura/${c.currentInvoice.id}`)}
              accessibilityRole="button"
            >
              <View style={[styles.plastic, { backgroundColor: c.color }]}>
                <Row>
                  <Text style={styles.cardName}>{c.name}</Text>
                  <Text style={styles.cardBrand}>{c.brand ?? ''}</Text>
                </Row>
                <Text style={styles.cardSmall}>
                  Fecha dia {c.closingDay} · vence dia {c.dueDay}
                </Text>
              </View>
              <Card style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, marginTop: -radius.lg }}>
                {c.closedUnpaidInvoices.map((inv) => (
                  <View key={inv.id} style={styles.toPay}>
                    <View style={{ flex: 1 }}>
                      <Body style={{ fontWeight: '600' }}>
                        Fatura fechada de {formatMonthLong(inv.referenceMonth.slice(0, 7))}
                      </Body>
                      <Body muted style={{ fontSize: 13 }}>
                        {formatCents(inv.totalCents)} · vence em {formatDate(inv.dueDate)}
                      </Body>
                    </View>
                    <Button small title="Pagar" onPress={() => router.push(`/pagar?invoiceId=${inv.id}`)} />
                  </View>
                ))}
                <Row>
                  <View>
                    <Body muted>Fatura de {formatMonthLong(c.currentInvoice.referenceMonth.slice(0, 7))}</Body>
                    <Money cents={c.currentInvoice.totalCents} size={20} />
                    <Body muted style={{ fontSize: 13 }}>Vence em {formatDate(c.currentInvoice.dueDate)}</Body>
                  </View>
                  {c.currentInvoice.paidAt ? <Badge text="Paga" tone="success" /> : <Badge text="Aberta" />}
                </Row>
                <View style={{ height: space.md }} />
                <ProgressBar value={c.limitCents ? c.usedCents / c.limitCents : 0} color={c.color} />
                <Text style={styles.limit}>
                  Disponível {formatCents(c.availableCents)} de {formatCents(c.limitCents)}
                </Text>
              </Card>
            </Pressable>
          ))}
          <Button title="+ Novo cartão" variant="secondary" onPress={() => router.push('/novo-cartao')} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  plastic: { borderRadius: radius.lg, padding: space.lg, paddingBottom: space.xl + space.md, minHeight: 110 },
  cardName: { color: colors.white, fontSize: 18, fontWeight: '700' },
  cardBrand: { color: '#E2E8F0', fontSize: 14, fontWeight: '600' },
  cardSmall: { color: '#E2E8F0', fontSize: 13, marginTop: space.xl },
  limit: { fontSize: 13, color: colors.textMuted, marginTop: 6 },
  toPay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.md,
  },
});
