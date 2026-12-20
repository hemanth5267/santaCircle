import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { santa } from './functions/santa/resource';

const backend = defineBackend({
  auth,
  data,
  santa,
});

// Nobody uses this app signed out, so guest (unauthenticated) identities
// stay off: least privilege.
const { cfnIdentityPool } = backend.auth.resources.cfnResources;
cfnIdentityPool.allowUnauthenticatedIdentities = false;

// Enable 7-day DynamoDB TTL auto-expiration on private/member game tables.
const { amplifyDynamoDbTables, cfnTables } = backend.data.resources.cfnResources;
for (const tableName of ['Participant', 'WishlistItem', 'Assignment'] as const) {
  const amplifyTable = amplifyDynamoDbTables[tableName];
  if (amplifyTable) {
    amplifyTable.timeToLiveAttribute = { attributeName: 'ttl', enabled: true };
  }
  const cfnTable = cfnTables[tableName];
  if (cfnTable) {
    cfnTable.timeToLiveSpecification = { attributeName: 'ttl', enabled: true };
  }
}
