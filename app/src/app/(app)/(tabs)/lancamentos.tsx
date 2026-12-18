import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { MonthPicker, TransactionItem } from '../../../components/finance';
import {
  Button,
  Card,
  Chips,
  confirmAction,
  Empty,
  ErrorBox,
  Loading,
  Money,
  notify,
  Row,
  Screen,
  Body,
} from '../../../components/ui';
import { api, ApiError, type Transaction } from '../../../lib/api';
import { todayIso } from '../../../lib/format';
import { useFetch } from '../../../lib/use-fetch';
import { space } from '../../../theme';

type Filter = 'all' | 'income' | 'expense';

export default function Transactions() {
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [filter, setFilter] = useState<Filter>('all');
  const kind = filter === 'all' ? '' : `&kind=${filter}`;
  const { data, error, reload } = useFetch<Transaction[]>(`/transactions?month=${month}${kind}`);

  const income = data?.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountCents, 0) ?? 0;
  const expense = data?.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountCents, 0) ?? 0;

  async function onPressItem(t: Transaction) {
    if (t.status === 'pending' && t.accountId) {
      const ok = await confirmAction('Marcar como pago?', `${t.description} passa a contar no saldo da conta.`);
      if (ok) {
        await api.patch(`/transactions/${t.id}`, { status: 'paid' }).catch(() => {});
        return reload();
      }
    }
    const isGroup = t.installmentTotal > 1;
    const ok = await confirmAction(
      'Excluir lançamento?',
      isGroup
        ? `“${t.description}” faz parte de um parcelamento de ${t.installmentTotal}x. Todas as parcelas serão excluídas.`
        : `“${t.description}” será excluído.`,
    );
    if (!ok) return;
    try {
      await api.delete(`/transactions/${t.id}${isGroup ? '?scope=all' : ''}`);
      reload();
    } catch (e) {
      notify(e instanceof ApiError ? e.friendly : 'Não foi possível excluir.');
    }
  }

  return (
    <Screen>
      <MonthPicker month={month} onChange={setMonth} />
      <Chips<Filter>
        options={[
          { value: 'all', label: 'Todos' },
          { value: 'income', label: 'Receitas' },
          { value: 'expense', label: 'Despesas' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <Card>
        <Row>
          <View>
            <Body muted>Receitas</Body>
            <Money cents={income} tone="income" />
          </View>
          <View>
            <Body muted>Despesas</Body>
            <Money cents={expense} tone="expense" />
          </View>
          <View>
            <Body muted>Resultado</Body>
            <Money cents={income - expense} tone="auto" />
          </View>
        </Row>
      </Card>
      <Button title="+ Novo lançamento" onPress={() => router.push('/novo-lancamento')} />
      <View style={{ height: space.md }} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty title="Nenhum lançamento neste mês" />
      ) : (
        <Card>
          <Body muted style={{ fontSize: 12 }}>
            {Platform.OS === 'web' ? 'Clique' : 'Toque'} num lançamento para excluir (ou marcar como pago, se estiver
            pendente).
          </Body>
          {data.map((t) => (
            <TransactionItem key={t.id} t={t} onPress={() => onPressItem(t)} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
