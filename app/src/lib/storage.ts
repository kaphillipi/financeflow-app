import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Guarda o refresh token: no celular, no cofre do sistema (Keychain/Keystore);
 * no navegador, no localStorage. O access token fica só em memória.
 */
export async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

export async function setItem(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (value === null) globalThis.localStorage?.removeItem(key);
      else globalThis.localStorage?.setItem(key, value);
    } catch {
      // navegação privada pode bloquear o storage: a sessão dura só até fechar a aba
    }
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}
