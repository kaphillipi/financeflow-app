import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { DateField } from '../../components/date-field';
import { Button, Card, Chips, ErrorBox, Field, Screen } from '../../components/ui';
import { api, ApiError, type Category } from '../../lib/api';
import { parseMoneyToCents, todayIso } from '../../lib/format';
import { useFetch } from '../../lib/use-fetch';
import { colors } from '../../theme';

type Kind = 'payable' | 'receivable';

export default function NewBill() {
  const categories = useFetch<Category[]>('/categories');
  const [kind, setKind] = useState<Kind>('payable');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(todayIso());
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cats = useMemo(
    () => categories.data?.filter((c) => c.kind === (kind === 'payable' ? 'expense' : 'income')) ?? [],
    [categories.data, kind],
  );

  async function save() {
    setError(null);
    const cents = parseMoneyToCents(amount);
    if (!description.trim()) return setError('Informe a descrição.');
    if (!cents) return setError('Informe um valor válido.');
    setSaving(true);
    try {
      await api.post('/bills', { kind, description: description.trim(), amountCents: cents, dueDate, categoryId });
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
        <Chips<Kind>
          options={[
            { value: 'payable', label: 'A pagar', color: colors.expense },
            { value: 'receivable', label: 'A receber', color: colors.income },
          ]}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setCategoryId(null);
          }}
        />
        <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: Conta de luz" />
        <Field label="Valor" value={amount} onChangeText={setAmount} placeholder="0,00" keyboardType="decimal-pad" inputMode="decimal" />
        <DateField label="Vencimento" value={dueDate} onChange={setDueDate} />
        <Chips
          label="Categoria (opcional)"
          options={cats.map((c) => ({ value: c.id, label: c.name, color: c.color }))}
          value={categoryId}
          onChange={setCategoryId}
        />
        <Button title="Salvar" onPress={save} loading={saving} />
      </Card>
    </Screen>
  );
}
