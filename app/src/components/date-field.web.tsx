import { Text, View } from 'react-native';
import { colors, radius } from '../theme';

/** No navegador usa o seletor de data nativo do próprio navegador. */
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 }}>{label}</Text>
      <input
        type="date"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          minHeight: 48,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          padding: '0 12px',
          fontSize: 16,
          color: colors.text,
          background: colors.surface,
          fontFamily: 'inherit',
        }}
      />
    </View>
  );
}
