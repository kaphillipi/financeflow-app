import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api, ApiError } from './api';

/**
 * Busca dados da API e recarrega sempre que a tela volta a ficar visível
 * (ex.: depois de salvar um lançamento e voltar para a lista).
 */
export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const current = useRef(path);
  current.current = path;

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const result = await api.get<T>(path);
      if (current.current === path) {
        setData(result);
        setError(null);
      }
    } catch (e) {
      if (current.current === path) setError(e instanceof ApiError ? e.friendly : 'Erro ao carregar.');
    } finally {
      if (current.current === path) setLoading(false);
    }
  }, [path]);

  // Dispara ao entrar na tela, ao voltar para ela e quando o endereço muda (ex.: troca de mês).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data, error, loading, reload: load };
}
