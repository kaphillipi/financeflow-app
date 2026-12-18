import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { colors } from '../../../theme';

type IconName = React.ComponentProps<typeof Feather>['name'];
const icon =
  (name: IconName) =>
  ({ color, size }: { color: ColorValue; size: number }) => (
    <Feather name={name} color={typeof color === 'string' ? color : colors.textMuted} size={size} />
  );

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        tabBarStyle: { borderTopColor: colors.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="lancamentos" options={{ title: 'Lançamentos', tabBarIcon: icon('list') }} />
      <Tabs.Screen name="cartoes" options={{ title: 'Cartões', tabBarIcon: icon('credit-card') }} />
      <Tabs.Screen name="a-pagar" options={{ title: 'A pagar', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="mais" options={{ title: 'Mais', tabBarIcon: icon('menu') }} />
    </Tabs>
  );
}
