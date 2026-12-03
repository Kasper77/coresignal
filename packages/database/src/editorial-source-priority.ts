import { eq } from 'drizzle-orm';
import { sources } from './schema.js';

export function priorityEditorialSource() {
  return eq(sources.name, 'Google DeepMind');
}
