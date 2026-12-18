import { router, useLocalSearchParams } from 'expo-router';
import { TransactionItem } from '../../../components/finance';
import { Badge, Body, Button, Card, Empty, ErrorBox, Loading, Money, Row, Screen, Spacer } from '../../../components/ui';
import type { Invoice, Transaction } from '../../../lib/api';
import { formatDate, formatMonthLong } from '../../../lib/format';
import { useFetch } from '../../../lib/use-fetch';

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useFetch<Invoice & { items: Transaction[] }>(`/invoices/${id}`);

  if (error) return <Screen><ErrorBox message={error} onRetry={reload} /></Screen>;
  if (!data) return <Loading />;

  return (
    <Screen>
      <Card>
        <Row>
          <Body muted>Fatura de {formatMonthLong(data.referenceMonth.slice(0, 7))}</Body>
          {data.paidAt ? <Badge text={`Paga em ${formatDate(data.paidAt)}`} tone="success" /> : <Badge text="Aberta" />}
        </Row>
        <Money cents={data.totalCents} size={28} />
        <Body muted>
          Fecha em {formatDate(data.closingDate)} · vence em {formatDate(data.dueDate)}
        </Body>
        {!data.paidAt && data.totalCents > 0 ? (
          <>
            <Spacer />
            <Button title="Pagar fatura" onPress={() => router.push(`/pagar?invoiceId=${data.id}`)} />
          </>
        ) : null}
      </Card>
      <Card>
        {data.items.length ? (
          data.items.map((t) => <TransactionItem key={t.id} t={t} />)
        ) : (
          <Empty title="Nenhuma compra nesta fatura" />
        )}
      </Card>
    </Screen>
  );
}
