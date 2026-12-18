import { Stack } from 'expo-router';
import { colors } from '../../theme';

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.primary, headerTitleStyle: { color: colors.text } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="novo-lancamento" options={{ title: 'Novo lançamento', presentation: 'modal' }} />
      <Stack.Screen name="nova-conta" options={{ title: 'Nova conta', presentation: 'modal' }} />
      <Stack.Screen name="novo-cartao" options={{ title: 'Novo cartão', presentation: 'modal' }} />
      <Stack.Screen name="nova-conta-a-pagar" options={{ title: 'Nova conta a pagar/receber', presentation: 'modal' }} />
      <Stack.Screen name="pagar" options={{ title: 'Registrar pagamento', presentation: 'modal' }} />
      <Stack.Screen name="fatura/[id]" options={{ title: 'Fatura' }} />
      <Stack.Screen name="minhas-contas" options={{ title: 'Minhas contas' }} />
      <Stack.Screen name="alterar-senha" options={{ title: 'Alterar senha' }} />
      <Stack.Screen name="excluir-conta" options={{ title: 'Excluir minha conta' }} />
    </Stack>
  );
}
