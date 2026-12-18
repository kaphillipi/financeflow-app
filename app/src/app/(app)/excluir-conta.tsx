import { useState } from 'react';
import { Body, Button, Card, confirmAction, ErrorBox, Field, Screen, Spacer, Subtitle } from '../../components/ui';
import { api, ApiError, clearSession } from '../../lib/api';
import { useSession } from '../../session';

export default function DeleteAccount() {
  const { setUser } = useSession();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    if (!password) return setError('Digite sua senha para confirmar.');
    const ok = await confirmAction(
      'Excluir definitivamente?',
      'Sua conta e TODOS os seus dados serão apagados. Isso não pode ser desfeito.',
    );
    if (!ok) return;
    setLoading(true);
    try {
      await api.delete('/me', { password });
      await clearSession();
      setUser(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível excluir.');
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Card>
        <Subtitle>Isso apaga tudo</Subtitle>
        <Body>
          Sua conta, contas bancárias, cartões, faturas, lançamentos e contas a pagar serão excluídos de forma definitiva.
          Se quiser guardar uma cópia, use “Baixar meus dados” antes.
        </Body>
        <Spacer />
        {error ? <ErrorBox message={error} /> : null}
        <Field label="Sua senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
        <Button title="Excluir minha conta" variant="danger" onPress={submit} loading={loading} />
      </Card>
    </Screen>
  );
}
