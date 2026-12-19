import { createExpoSqliteExecutor } from './expo-sqlite-executor';
import { createSqliteRepository } from './sqlite-repository';
import type { MuscleLabRepository } from './types';

export function createPlatformRepository(): MuscleLabRepository {
  return createSqliteRepository(createExpoSqliteExecutor('muscle-lab.db'));
}
