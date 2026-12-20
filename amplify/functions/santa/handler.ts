import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/data';
import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime';
import type { Schema } from '../../data/resource';
import { createSantaHandler, type SantaDataClient } from './operations';

// The typed `$amplify/env/santa` module only exists after a successful sandbox
// codegen pass, so read the same injected variables from process.env.
const env = process.env as unknown as Parameters<typeof getAmplifyDataClientConfig>[0];

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();

export const handler = createSantaHandler(client as unknown as SantaDataClient);
