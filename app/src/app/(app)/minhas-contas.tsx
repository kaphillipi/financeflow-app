import { router } from 'expo-router';
import { View } from 'react-native';
import { Body, Button, Card, confirmAction, Empty, ErrorBox, Loading, Money, notify, Row, Screen } from '../../components/ui';
import { api, ApiError, type Account } from '../../lib/api';
import { useFetch } from '../../lib/use-fetch';

const TYPE_LABEL: Record<Account['type'], string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  wallet: 'Carteira',
  investment: 'Investimento',
};

export default function MyAccounts() {
  const { data, error, reload } = useFetch<Account[]>('/accounts');

  async function archive(a: Account) {
    const ok = await confirmAction('Arquivar conta?', `“${a.name}” sai das listas, mas os lançamentos antigos continuam no histórico.`);
    if (!ok) return;
    try {
      await api.delete(`/accounts/${a.id}`);
      reload();
    } catch (e) {
      notify(e instanceof ApiError ? e.friendly : 'Não foi possível arquivar.');
    }
  }

  if (error) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  const total = data.reduce((s, a) => s + a.balanceCents, 0);
  return (
    <Screen>
      <Card>
        <Body muted>Saldo total</Body>
        <Money cents={total} size={26} tone={total < 0 ? 'expense' : 'neutral'} />
      </Card>
      {data.length === 0 ? (
        <Empty title="Nenhuma conta cadastrada" />
      ) : (
        data.map((a) => (
          <Card key={a.id}>
            <Row>
              <View style={{ flex: 1 }}>
                <Body style={{ fontWeight: '700' }}>{a.name}</Body>
                <Body muted style={{ fontSize: 13 }}>{TYPE_LABEL[a.type]}</Body>
              </View>
              <Money cents={a.balanceCents} tone={a.balanceCents < 0 ? 'expense' : 'neutral'} />
            </Row>
            <Button small variant="ghost" title="Arquivar" onPress={() => archive(a)} style={{ alignSelf: 'flex-end' }} />
          </Card>
        ))
      )}
      <Button title="+ Nova conta" onPress={() => router.push('/nova-conta')} />
    </Screen>
  );
}
