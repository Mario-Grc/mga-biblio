// The unit-test builder runs specs without module isolation, so Dexie can be
// evaluated (via another spec) before `local.repository.spec.ts` gets to
// import `fake-indexeddb/auto`. Installing it here, before any test file,
// guarantees the global exists whenever Dexie is first evaluated.
import 'fake-indexeddb/auto';
