// The publisher rebases this module's script src; its own imports stay stable.
import { createKnott } from '../../knott/core/knott.js';
import { mountWeaves } from './runtime.js';

// Public pages read published configuration and data, without browser drafts.
const knott = createKnott({ storage: null });
await mountWeaves(document, { knott });
