import { router } from 'expo-router';
import { useState } from 'react';
import { Button, Card, ErrorBox, Field, notify, Screen } from '../../components/ui';
import { api, ApiError } from '../../lib/api';

export default function ChangePassword() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setError(null);
    setSaving(true);
    try {
      await api.post('/me/password', { currentPassword, newPassword });
      notify('Senha alterada.');
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível alterar.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
        <Field label="Senha atual" value={currentPassword} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
        <Field
          label="Nova senha"
          value={newPassword}
          onChangeText={setNew}
          secureTextEntry
          autoComplete="new-password"
          hint="Mínimo de 8 caracteres, com letras e números."
        />
        <Button title="Alterar senha" onPress={save} loading={saving} />
      </Card>
    </Screen>
  );
}
