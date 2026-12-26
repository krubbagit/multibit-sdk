import { runBackendContract } from '../testing/backend-contract';
import { createTokenStore, memoryStorage } from '../storage';
import { RemoteBackend } from '../remote-backend';

runBackendContract(
  'RemoteBackend',
  () =>
    new RemoteBackend({
      tokens: createTokenStore(memoryStorage(), 'token'),
      baseUrl: 'https://api.test/api',
      fetchImpl: (() => Promise.reject(new Error('no network in the contract suite'))) as unknown as typeof fetch,
    }),
);
