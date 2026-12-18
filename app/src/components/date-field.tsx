import { useEffect, useState } from 'react';
import { Field } from './ui';

/**
 * Celular (por enquanto): campo de texto DD/MM/AAAA.
 * Quando o app for para as lojas, trocar pelo seletor nativo de data.
 */
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  const toBr = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '');
  const [text, setText] = useState(toBr(value));
  useEffect(() => setText(toBr(value)), [value]);
  const valid = /^\d{2}\/\d{2}\/\d{4}$/.test(text);

  return (
    <Field
      label={label}
      value={text}
      placeholder="DD/MM/AAAA"
      keyboardType="number-pad"
      maxLength={10}
      error={text.length === 10 && !valid ? 'Data inválida' : null}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, '').slice(0, 8);
        const masked = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
        setText(masked);
        if (digits.length === 8) onChange(`${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`);
      }}
    />
  );
}
