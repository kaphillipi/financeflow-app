import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { BillItem } from '../../../components/finance';
import { Button, Card, Chips, confirmAction, Empty, ErrorBox, Loading, notify, Screen } from '../../../components/ui';
import { api, ApiError, type Bill } from '../../../lib/api';
import { useFetch } from '../../../lib/use-fetch';
import { space } from '../../../theme';

type Status = 'pending' | 'paid';

export default function BillsScreen() {
  const [status, setStatus] = useState<Status>('pending');
  const { data, error, reload } = useFetch<Bill[]>(`/bills?status=${status}`);

  async function onPress(b: Bill) {
    if (b.status === 'pending') {
      router.push(`/pagar?billId=${b.id}`);
      return;
    }
    const ok = await confirmAction('Excluir registro?', `“${b.description}” será removida da lista. O lançamento do pagamento continua.`);
    if (!ok) return;
    try {
      await api.delete(`/bills/${b.id}`);
      reload();
    } catch (e) {
      notify(e instanceof ApiError ? e.friendly : 'Não foi possível excluir.');
    }
  }

  return (
    <Screen>
      <Chips<Status>
        options={[
          { value: 'pending', label: 'Pendentes' },
          { value: 'paid', label: 'Pagas e recebidas' },
        ]}
        value={status}
        onChange={setStatus}
      />
      <Button title="+ Nova conta a pagar/receber" onPress={() => router.push('/nova-conta-a-pagar')} />
      <View style={{ height: space.md }} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty
          title={status === 'pending' ? 'Nenhuma conta pendente' : 'Nada pago ainda'}
          text={status === 'pending' ? 'Cadastre boletos e recebimentos para não esquecer os vencimentos.' : undefined}
        />
      ) : (
        <Card>
          {data.map((b) => (
            <BillItem key={b.id} b={b} onPress={() => onPress(b)} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
