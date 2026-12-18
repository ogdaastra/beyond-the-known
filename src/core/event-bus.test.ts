import { describe, expect, it, vi } from 'vitest';
import { TypedEventBus } from './event-bus';

interface TestEvents {
  ping: { readonly n: number };
  other: { readonly s: string };
}

describe('TypedEventBus', () => {
  it('delivers payloads to subscribers of that event only', () => {
    const bus = new TypedEventBus<TestEvents>();
    const ping = vi.fn();
    const other = vi.fn();
    bus.on('ping', ping);
    bus.on('other', other);
    bus.emit('ping', { n: 1 });
    expect(ping).toHaveBeenCalledWith({ n: 1 });
    expect(other).not.toHaveBeenCalled();
  });

  it('unsubscribes', () => {
    const bus = new TypedEventBus<TestEvents>();
    const handler = vi.fn();
    const off = bus.on('ping', handler);
    off();
    bus.emit('ping', { n: 1 });
    expect(handler).not.toHaveBeenCalled();
    expect(bus.listenerCount('ping')).toBe(0);
  });

  it('once fires a single time', () => {
    const bus = new TypedEventBus<TestEvents>();
    const handler = vi.fn();
    bus.once('ping', handler);
    bus.emit('ping', { n: 1 });
    bus.emit('ping', { n: 2 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('isolates a throwing handler so later handlers still run', () => {
    const errors: unknown[] = [];
    const bus = new TypedEventBus<TestEvents>((error) => errors.push(error));
    const after = vi.fn();
    bus.on('ping', () => {
      throw new Error('boom');
    });
    bus.on('ping', after);
    bus.emit('ping', { n: 1 });
    expect(after).toHaveBeenCalled();
    expect(errors).toHaveLength(1);
  });

  it('allows handlers to unsubscribe during dispatch', () => {
    const bus = new TypedEventBus<TestEvents>();
    const second = vi.fn();
    const off = bus.on('ping', () => {
      off();
    });
    bus.on('ping', second);
    bus.emit('ping', { n: 1 });
    bus.emit('ping', { n: 2 });
    expect(second).toHaveBeenCalledTimes(2);
  });
});
