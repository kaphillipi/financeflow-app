import { useState } from 'react';
import { Body, Button, Card, ErrorBox, Field, Screen, Spacer } from '../components/ui';
import { api, ApiError } from '../lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>('/auth/forgot-password', { email: email.trim() });
      setSent(res.message);
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível enviar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Card>
        {sent ? (
          <Body>{sent}</Body>
        ) : (
          <>
            <Body muted>Informe seu e-mail. Se ele estiver cadastrado, você receberá um link para criar uma nova senha.</Body>
            <Spacer />
            {error ? <ErrorBox message={error} /> : null}
            <Field
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              inputMode="email"
            />
            <Button title="Enviar link" onPress={submit} loading={loading} />
          </>
        )}
      </Card>
    </Screen>
  );
}
