// Falcon v2 — one tiny event bus. The panel listens over SSE instead of polling.
import { EventEmitter } from 'node:events';

export const bus = new EventEmitter();
bus.setMaxListeners(100);

/**
 * Publish a panel event. `kind` is a short topic such as 'accounts', 'job',
 * 'message' or 'log'; `data` is anything JSON-serializable.
 */
export function publish(kind, data = null) {
  bus.emit('event', { kind, data, at: Date.now() });
}

export function onEvent(fn) {
  bus.on('event', fn);
  return () => bus.off('event', fn);
}
