import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BillItem, CategoryBreakdown, IncomeExpenseChart, MonthPicker, TransactionItem } from '../../../components/finance';
import { Body, Button, Card, Empty, ErrorBox, Loading, Money, Row, Screen, Subtitle } from '../../../components/ui';
import type { Account, Dashboard } from '../../../lib/api';
import { todayIso } from '../../../lib/format';
import { useFetch } from '../../../lib/use-fetch';
import { useSession } from '../../../session';
import { colors, space } from '../../../theme';

export default function Home() {
  const { user } = useSession();
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const dash = useFetch<Dashboard>(`/dashboard?month=${month}`);
  const accounts = useFetch<Account[]>('/accounts');

  if (accounts.data && accounts.data.length === 0) {
    return (
      <Screen>
        <Card>
          <Subtitle>Olá, {user?.name.split(' ')[0]}! 👋</Subtitle>
          <Body>
            Para começar, cadastre a conta onde seu dinheiro fica: conta corrente, poupança ou a carteira. Depois é só
            lançar receitas e despesas.
          </Body>
          <View style={{ height: space.lg }} />
          <Button title="Cadastrar minha primeira conta" onPress={() => router.push('/nova-conta')} />
        </Card>
      </Screen>
    );
  }

  const d = dash.data;
  return (
    <Screen>
      <MonthPicker month={month} onChange={setMonth} />
      {dash.error ? <ErrorBox message={dash.error} onRetry={dash.reload} /> : null}
      {!d ? (
        <Loading />
      ) : (
        <>
          <Card style={{ backgroundColor: colors.primary, borderColor: colors.primary }}>
            <Text style={styles.heroLabel}>Saldo em contas</Text>
            <Money cents={d.totalBalanceCents} size={30} style={{ color: colors.white }} />
            <View style={styles.heroRow}>
              <View>
                <Text style={styles.heroLabel}>Receitas do mês</Text>
                <Money cents={d.realized.incomeCents} size={17} style={{ color: '#BBF7D0' }} />
              </View>
              <View>
                <Text style={styles.heroLabel}>Despesas do mês</Text>
                <Money cents={d.realized.expenseCents} size={17} style={{ color: '#FECACA' }} />
              </View>
            </View>
            {d.forecast.expenseCents !== d.realized.expenseCents || d.forecast.incomeCents !== d.realized.incomeCents ? (
              <Text style={[styles.heroLabel, { marginTop: space.sm }]}>
                Previsto com pendentes: resultado de {''}
                <Money cents={d.forecast.resultCents} size={13} style={{ color: colors.white }} />
              </Text>
            ) : null}
          </Card>

          <Button title="+ Novo lançamento" onPress={() => router.push('/novo-lancamento')} />
          <View style={{ height: space.md }} />

          {d.bills.overdue.length + d.bills.upcoming.length > 0 ? (
            <Card>
              <Subtitle>Contas a vencer</Subtitle>
              {[...d.bills.overdue, ...d.bills.upcoming].map((b) => (
                <BillItem key={b.id} b={{ ...b, overdue: b.dueDate < todayIso() }} onPress={() => router.push(`/pagar?billId=${b.id}`)} />
              ))}
            </Card>
          ) : null}

          <Card>
            <Subtitle>Despesas por categoria</Subtitle>
            {d.expensesByCategory.length ? (
              <CategoryBreakdown items={d.expensesByCategory} />
            ) : (
              <Body muted>Nenhuma despesa neste mês.</Body>
            )}
          </Card>

          <Card>
            <Subtitle>Últimos 6 meses</Subtitle>
            <IncomeExpenseChart series={d.series} />
          </Card>

          <Card>
            <Row>
              <Subtitle>Últimos lançamentos</Subtitle>
            </Row>
            {d.recentTransactions.length ? (
              d.recentTransactions.map((t) => <TransactionItem key={t.id} t={t} />)
            ) : (
              <Empty title="Nada por aqui ainda" text="Seus lançamentos vão aparecer aqui." />
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroLabel: { color: '#E0E7FF', fontSize: 13, marginBottom: 2 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.lg },
});
