import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, ErrorBox, Field, LinkText, Screen, Spacer } from '../components/ui';
import { ApiError } from '../lib/api';
import { useSession } from '../session';
import { colors } from '../theme';

export default function SignIn() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError(null);
    if (!email || !password) return setError('Preencha e-mail e senha.');
    setLoading(true);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.friendly : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <Text style={styles.logo}>FinanceFlow</Text>
        <Text style={styles.tagline}>Suas finanças, sem planilha.</Text>
      </View>
      <Card>
        {error ? <ErrorBox message={error} /> : null}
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
          autoComplete="current-password"
          onSubmitEditing={submit}
        />
        <Button title="Entrar" onPress={submit} loading={loading} />
        <Spacer />
        <View style={{ alignItems: 'center' }}>
          <LinkText onPress={() => router.push('/esqueci-senha')}>Esqueci minha senha</LinkText>
        </View>
      </Card>
      <View style={styles.footer}>
        <Text style={{ color: colors.textMuted }}>Ainda não tem conta? </Text>
        <LinkText onPress={() => router.push('/cadastro')}>Criar conta grátis</LinkText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginTop: 48, marginBottom: 24 },
  logo: { fontSize: 34, fontWeight: '800', color: colors.primary, letterSpacing: -0.5 },
  tagline: { fontSize: 16, color: colors.textMuted, marginTop: 4 },
  footer: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', marginTop: 8 },
});
