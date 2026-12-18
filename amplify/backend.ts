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
