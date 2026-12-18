import Feather from '@expo/vector-icons/Feather';
import { router, type Href } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Card, confirmAction, notify, Screen, Subtitle } from '../../../components/ui';
import { api, API_URL } from '../../../lib/api';
import { useSession } from '../../../session';
import { colors, space } from '../../../theme';

type IconName = React.ComponentProps<typeof Feather>['name'];

function Item({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
      <Feather name={icon} size={20} color={danger ? colors.expense : colors.primary} />
      <Text style={[styles.itemText, danger && { color: colors.expense }]}>{label}</Text>
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function More() {
  const { user, signOut } = useSession();
  const go = (href: Href) => () => router.push(href);

  async function exportData() {
    try {
      const data = await api.get<unknown>('/me/export');
      const json = JSON.stringify(data, null, 2);
      if (Platform.OS === 'web') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'financeflow-meus-dados.json';
        a.click();
        URL.revokeObjectURL(url);
      } else {
        notify('A exportação pelo celular chega na versão das lojas. Use o navegador por enquanto.');
      }
    } catch {
      notify('Não foi possível exportar agora.');
    }
  }

  async function logout() {
    if (await confirmAction('Sair', 'Deseja sair da sua conta?')) await signOut();
  }

  return (
    <Screen>
      <Card>
        <Subtitle>{user?.name}</Subtitle>
        <Body muted>{user?.email}</Body>
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        <Item icon="briefcase" label="Minhas contas" onPress={go('/minhas-contas')} />
        <Item icon="credit-card" label="Cartões" onPress={go('/cartoes')} />
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        <Item icon="lock" label="Alterar senha" onPress={go('/alterar-senha')} />
        <Item icon="download" label="Baixar meus dados" onPress={exportData} />
        <Item icon="shield" label="Política de privacidade" onPress={go('/privacidade')} />
        <Item icon="file-text" label="Termos de uso" onPress={go('/termos')} />
      </Card>

      <Card style={{ paddingVertical: 0 }}>
        <Item icon="log-out" label="Sair" onPress={logout} />
        <Item icon="trash-2" label="Excluir minha conta" onPress={go('/excluir-conta')} danger />
      </Card>

      <View style={{ alignItems: 'center', marginTop: space.md }}>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>FinanceFlow 1.0 · por KODRYX TECH</Text>
        {__DEV__ ? <Text style={{ color: colors.textMuted, fontSize: 11 }}>API: {API_URL}</Text> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemText: { flex: 1, fontSize: 16, color: colors.text },
});
