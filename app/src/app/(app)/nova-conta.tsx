import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, Chips, ErrorBox, Field, Screen } from '../../components/ui';
import { api, ApiError, type Account } from '../../lib/api';
import { parseMoneyToCents } from '../../lib/format';

const COLORS = ['#4F46E5', '#7C3AED', '#0891B2', '#059669', '#EA580C', '#DB2777'];

export default function NewAccount() {
  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('checking');
  const [balance, setBalance] = useState('');
  const [negative, setNegative] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    if (!name.trim()) return setError('Informe o nome da conta.');
    const cents = balance.trim() ? parseMoneyToCents(balance) : 0;
    if (cents === null) return setError('Saldo inválido. Exemplo: 1.250,00');
    setSaving(true);
    try {
      await api.post('/accounts', {
        name: name.trim(),
        type,
        initialBalanceCents: negative ? -cents : cents,
        color,
      });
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
        <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Itaú, Nubank, Carteira" />
        <Chips<Account['type']>
          label="Tipo"
          options={[
            { value: 'checking', label: 'Conta corrente' },
            { value: 'savings', label: 'Poupança' },
            { value: 'wallet', label: 'Carteira' },
            { value: 'investment', label: 'Investimento' },
          ]}
          value={type}
          onChange={setType}
        />
        <Field
          label="Saldo atual"
          value={balance}
          onChangeText={setBalance}
          placeholder="0,00"
          keyboardType="decimal-pad"
          inputMode="decimal"
          hint="Quanto tem nesta conta hoje. Os próximos lançamentos partem daqui."
        />
        <Chips<'pos' | 'neg'>
          options={[
            { value: 'pos', label: 'Saldo positivo' },
            { value: 'neg', label: 'Saldo negativo' },
          ]}
          value={negative ? 'neg' : 'pos'}
          onChange={(v) => setNegative(v === 'neg')}
        />
        <Chips label="Cor" options={COLORS.map((c) => ({ value: c, label: '  ', color: c }))} value={color} onChange={setColor} />
        <Button title="Salvar conta" onPress={save} loading={saving} />
      </Card>
    </Screen>
  );
}
