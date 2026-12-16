import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { initDB } from '@/api/db';
import { PIN_KEY } from '@/constants/auth';
import { hydrateAllStores } from '@/store/hydrate';
import { startDerivedSync } from '@/store/sync';

/**
 * Startup: migrate the database, load every store, start derived-data sync,
 * and check whether a PIN is set. `ready` flips once the data is loaded.
 */
export function useAppBootstrap() {
  const [ready, setReady] = useState(false);
  const [hasPin, setHasPin] = useState(false);

  useEffect(() => {
    initDB();
    SecureStore.getItemAsync(PIN_KEY).then(stored => setHasPin(!!stored));
    hydrateAllStores();
    startDerivedSync();
    setReady(true);
  }, []);

  return { ready, hasPin };
}
