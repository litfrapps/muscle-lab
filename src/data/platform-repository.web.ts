import { createSeededWebRepository } from './memory-repository';
import type { MuscleLabRepository } from './types';

export function createPlatformRepository(): MuscleLabRepository {
  return createSeededWebRepository();
}
