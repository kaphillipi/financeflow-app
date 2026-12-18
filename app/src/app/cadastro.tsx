import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Card, ErrorBox, Field, LinkText, Screen } from '../components/ui';
import { ApiError } from '../lib/api';
import { useSession } from '../session';
import { colors } from '../theme';

export default function SignUp() {
  const { signUp } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    if (!accepted) return setError('Para continuar, aceite os termos de uso e a política de privacidade.');
    setLoading(true);
    try {
      await signUp({ name: name.trim(), email: email.trim(), password, acceptTerms: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível criar a conta.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
        <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" />
        <Field
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
        />
        <Field
          label="Senha"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          hint="Mínimo de 8 caracteres, com letras e números."
        />
        <Pressable
          onPress={() => setAccepted((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 16 }}
        >
          <View
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              borderWidth: 2,
              borderColor: accepted ? colors.primary : colors.border,
              backgroundColor: accepted ? colors.primary : colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: 1,
            }}
          >
            {accepted ? <Text style={{ color: colors.white, fontWeight: '800', fontSize: 13 }}>✓</Text> : null}
          </View>
          <Text style={{ flex: 1, color: colors.text, lineHeight: 22 }}>
            Li e aceito os <LinkText onPress={() => router.push('/termos')}>termos de uso</LinkText> e a{' '}
            <LinkText onPress={() => router.push('/privacidade')}>política de privacidade</LinkText>.
          </Text>
        </Pressable>
        <Button title="Criar conta" onPress={submit} loading={loading} />
      </Card>
    </Screen>
  );
}
