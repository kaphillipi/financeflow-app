import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chips, ErrorBox, Field, Screen } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { parseMoneyToCents } from '../../lib/format';

const COLORS = ['#1E293B', '#7C3AED', '#DB2777', '#EA580C', '#0891B2', '#16A34A'];

export default function NewCard() {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [limit, setLimit] = useState('');
  const [closingDay, setClosingDay] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    const limitCents = parseMoneyToCents(limit);
    const c = Number(closingDay);
    const d = Number(dueDay);
    if (!name.trim()) return setError('Informe o nome do cartão.');
    if (limitCents === null) return setError('Informe o limite, por exemplo 5.000,00.');
    if (!(c >= 1 && c <= 31) || !(d >= 1 && d <= 31)) return setError('Dias de fechamento e vencimento: de 1 a 31.');
    setSaving(true);
    try {
      await api.post('/cards', { name: name.trim(), brand: brand.trim() || null, limitCents, closingDay: c, dueDay: d, color });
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
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Nubank" />
        <Field label="Bandeira (opcional)" value={brand} onChangeText={setBrand} placeholder="Ex.: Mastercard" />
        <Field label="Limite" value={limit} onChangeText={setLimit} placeholder="0,00" keyboardType="decimal-pad" inputMode="decimal" />
        <Field
          label="Dia do fechamento"
          value={closingDay}
          onChangeText={(t) => setClosingDay(t.replace(/\D/g, ''))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={2}
          hint="Compras feitas a partir deste dia entram na fatura seguinte."
        />
        <Field
          label="Dia do vencimento"
          value={dueDay}
          onChangeText={(t) => setDueDay(t.replace(/\D/g, ''))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={2}
        />
        <Chips
          label="Cor"
          options={COLORS.map((c) => ({ value: c, label: '  ', color: c }))}
          value={color}
          onChange={setColor}
        />
        <Button title="Salvar cartão" onPress={save} loading={saving} />
      </Card>
    </Screen>
  );
}
