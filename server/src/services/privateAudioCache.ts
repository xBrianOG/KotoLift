import { createHash } from 'node:crypto';

/** Separate namespaces by owner and include the actual voice and model. */
export function privateAudioCacheKey(ownerId: string, text: string, voice: string, rate: number, model: string): string {
  if (!ownerId) throw new Error('Authenticated audio owner required');
  return createHash('sha256').update(JSON.stringify([ownerId,text,voice,rate,model])).digest('hex');
}
