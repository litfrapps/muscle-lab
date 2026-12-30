import { useState, useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { mergeExerciseCatalog } from '@/domain/exercises';
import type { Exercise } from '@/domain/types';
import { useRepository } from './RepositoryProvider';
export function useCatalog() {
  const { repository, ready } = useRepository();
  const [custom, setCustom] = useState<Exercise[]>([]);
  const [deletedBuiltins, setDeletedBuiltins] = useState<string[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let mounted = true;
      void Promise.all([
        repository.listCustomExercises({ includeArchived: true }),
        repository.listDeletedBuiltinExerciseIds(),
      ])
        .then(([list, deleted]) => {
          if (!mounted) return;
          setCustom(list);
          setDeletedBuiltins(deleted);
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [ready, repository])
  );
  return useMemo(
    () =>
      new Map(
        mergeExerciseCatalog(custom, deletedBuiltins).map((e) => [e.id, e])
      ),
    [custom, deletedBuiltins]
  );
}
