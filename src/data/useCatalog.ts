import { useState, useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { BUILTIN_EXERCISES } from '@/domain/exercises';
import type { Exercise } from '@/domain/types';
import { useRepository } from './RepositoryProvider';
export function useCatalog() {
  const { repository } = useRepository();
  const [custom, setCustom] = useState<Exercise[]>([]);
  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      void repository
        .listCustomExercises({ includeArchived: true })
        .then((list) => {
          if (mounted) setCustom(list);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [repository])
  );
  return useMemo(
    () => new Map([...BUILTIN_EXERCISES, ...custom].map((e) => [e.id, e])),
    [custom]
  );
}
