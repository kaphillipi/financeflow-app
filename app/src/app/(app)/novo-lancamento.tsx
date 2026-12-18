import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { DateField } from '../../components/date-field';
import { Button, Card, Chips, ErrorBox, Field, Loading, Screen } from '../../components/ui';
import { api, ApiError, type Account, type Card as CardT, type Category } from '../../lib/api';
import { formatCents, parseMoneyToCents, todayIso } from '../../lib/format';
import { useFetch } from '../../lib/use-fetch';
import { colors } from '../../theme';

type Kind = 'expense' | 'income';
type Where = 'account' | 'card';

export default function NewTransaction() {
  const accounts = useFetch<Account[]>('/accounts');
  const cards = useFetch<CardT[]>('/cards');
  const categories = useFetch<Category[]>('/categories');

  const [kind, setKind] = useState<Kind>('expense');
  const [where, setWhere] = useState<Where>('account');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [accountId, setAccountId] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [installments, setInstallments] = useState('1');
  const [pending, setPending] = useState<'paid' | 'pending'>('paid');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accountId && accounts.data?.length) setAccountId(accounts.data[0].id);
  }, [accounts.data, accountId]);
  useEffect(() => {
    if (!cardId && cards.data?.length) setCardId(cards.data[0].id);
  }, [cards.data, cardId]);
  useEffect(() => {
    if (kind === 'income') setWhere('account');
    setCategoryId(null);
  }, [kind]);

  const cats = useMemo(() => categories.data?.filter((c) => c.kind === kind) ?? [], [categories.data, kind]);
  const cents = parseMoneyToCents(amount);
  const n = Math.max(1, Math.min(48, Number(installments) || 1));

  async function save() {
    setError(null);
    if (!description.trim()) return setError('Informe a descrição.');
    if (!cents) return setError('Informe um valor válido, por exemplo 150,90.');
    setSaving(true);
    try {
      await api.post('/transactions', {
        kind,
        description: description.trim(),
        amountCents: cents,
        date,
        categoryId,
        accountId: where === 'account' ? accountId : null,
        cardId: where === 'card' ? cardId : null,
        installments: kind === 'expense' ? n : 1,
        status: where === 'account' ? pending : 'paid',
      });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  if (!accounts.data || !cards.data || !categories.data) return <Loading />;

  return (
    <Screen>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
        <Chips<Kind>
          options={[
            { value: 'expense', label: 'Despesa', color: colors.expense },
            { value: 'income', label: 'Receita', color: colors.income },
          ]}
          value={kind}
          onChange={setKind}
        />
        <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: Mercado" />
        <Field
          label={n > 1 ? 'Valor total' : 'Valor'}
          value={amount}
          onChangeText={setAmount}
          placeholder="0,00"
          keyboardType="decimal-pad"
          inputMode="decimal"
          hint={n > 1 && cents ? `${n}x de aproximadamente ${formatCents(Math.floor(cents / n))}` : undefined}
        />
        <DateField label={where === 'card' ? 'Data da compra' : 'Data'} value={date} onChange={setDate} />

        {kind === 'expense' && cards.data.length > 0 ? (
          <Chips<Where>
            label="Pagar com"
            options={[
              { value: 'account', label: 'Conta / dinheiro' },
              { value: 'card', label: 'Cartão de crédito' },
            ]}
            value={where}
            onChange={setWhere}
          />
        ) : null}

        {where === 'account' ? (
          <Chips
            label="Conta"
            options={accounts.data.map((a) => ({ value: a.id, label: a.name, color: a.color }))}
            value={accountId}
            onChange={setAccountId}
          />
        ) : (
          <Chips
            label="Cartão"
            options={cards.data.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
            value={cardId}
            onChange={setCardId}
          />
        )}

        <Chips
          label="Categoria"
          options={cats.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
          value={categoryId}
          onChange={setCategoryId}
        />

        {kind === 'expense' ? (
          <Field
            label="Parcelas"
            value={installments}
            onChangeText={(t) => setInstallments(t.replace(/\D/g, ''))}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={2}
            hint={where === 'card' ? 'Cada parcela entra numa fatura.' : 'Cada parcela vira um lançamento mensal.'}
          />
        ) : null}

        {where === 'account' ? (
          <Chips<'paid' | 'pending'>
            label="Situação"
            options={[
              { value: 'paid', label: kind === 'income' ? 'Recebido' : 'Pago' },
              { value: 'pending', label: 'Pendente' },
            ]}
            value={pending}
            onChange={setPending}
          />
        ) : null}

        {accounts.data.length === 0 ? (
          <Text style={{ color: colors.warning, marginBottom: 12 }}>Cadastre uma conta antes de lançar.</Text>
        ) : null}
        <Button title="Salvar" onPress={save} loading={saving} disabled={accounts.data.length === 0} />
      </Card>
    </Screen>
  );
}
