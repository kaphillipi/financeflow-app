import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Body, Button, Card, ErrorBox, Field, Screen, Spacer } from '../components/ui';
import { api, ApiError } from '../lib/api';

export default function ResetPassword() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível alterar a senha.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <Screen>
        <Card>
          <Body>Link inválido. Peça um novo em “Esqueci minha senha”.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <Card>
        {done ? (
          <>
            <Body>Senha alterada! Entre com a nova senha.</Body>
            <Spacer />
            <Button title="Ir para o login" onPress={() => router.replace('/entrar')} />
          </>
        ) : (
          <>
            {error ? <ErrorBox message={error} /> : null}
            <Field
              label="Nova senha"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              hint="Mínimo de 8 caracteres, com letras e números."
            />
            <Button title="Salvar nova senha" onPress={submit} loading={loading} />
          </>
        )}
      </Card>
    </Screen>
  );
}
