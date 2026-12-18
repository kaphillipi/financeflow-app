import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { DateField } from '../../components/date-field';
import { Body, Button, Card, Chips, ErrorBox, Loading, Money, Screen, Spacer } from '../../components/ui';
import { api, ApiError, type Account, type Bill, type Invoice } from '../../lib/api';
import { todayIso } from '../../lib/format';
import { useFetch } from '../../lib/use-fetch';

/** Registra o pagamento de uma fatura (?invoiceId=) ou de uma conta a pagar/receber (?billId=). */
export default function Pay() {
  const { invoiceId, billId } = useLocalSearchParams<{ invoiceId?: string; billId?: string }>();
  const accounts = useFetch<Account[]>('/accounts');
  const invoice = useFetch<Invoice>(invoiceId ? `/invoices/${invoiceId}` : null);
  const bills = useFetch<Bill[]>(billId ? '/bills?status=pending' : null);
  const bill = bills.data?.find((b) => b.id === billId);

  const [accountId, setAccountId] = useState<string | null>(null);
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accountId && accounts.data?.length) setAccountId(accounts.data[0].id);
  }, [accounts.data, accountId]);

  const amount = invoice.data?.totalCents ?? bill?.amountCents ?? 0;
  const receiving = bill?.kind === 'receivable';
  const label = invoice.data ? 'Pagamento da fatura' : bill?.description ?? '';

  async function confirm() {
    if (!accountId) return setError('Escolha a conta.');
    setError(null);
    setSaving(true);
    try {
      if (invoiceId) await api.post(`/invoices/${invoiceId}/pay`, { accountId, date });
      else await api.post(`/bills/${billId}/pay`, { accountId, date });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível registrar.');
    } finally {
      setSaving(false);
    }
  }

  if (!accounts.data || (invoiceId && !invoice.data) || (billId && !bills.data)) return <Loading />;
  if (billId && !bill) {
    return (
      <Screen>
        <Card>
          <Body>Esta conta não está mais pendente.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
        <Body muted>{label}</Body>
        <Money cents={amount} size={28} tone={receiving ? 'income' : 'expense'} />
        <Spacer />
        <Chips
          label={receiving ? 'Receber na conta' : 'Pagar com a conta'}
          options={accounts.data.map((a) => ({ value: a.id, label: a.name, color: a.color }))}
          value={accountId}
          onChange={setAccountId}
        />
        <DateField label={receiving ? 'Data do recebimento' : 'Data do pagamento'} value={date} onChange={setDate} />
        <Button title={receiving ? 'Confirmar recebimento' : 'Confirmar pagamento'} onPress={confirm} loading={saving} />
      </Card>
    </Screen>
  );
}
