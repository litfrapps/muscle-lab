import {
  createIndexedDbSnapshotStore,
  createWebStorageRepository,
} from './web-storage-repository';
import type { MuscleLabRepository } from './types';

export function createPlatformRepository(): MuscleLabRepository {
  return createWebStorageRepository(createIndexedDbSnapshotStore());
}
