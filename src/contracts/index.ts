/**
 * Shared contracts: the typed boundary between all six workstreams.
 * Owned by the coordinator. Changes require an Interface Change Proposal
 * (docs/technical/INTERFACES.md) and must keep every module compiling.
 */
export * from './content';
export * from './events';
export * from './ids';
export * from './math';
export * from './player';
export * from './quality';
export * from './save';
export * from './services';
export * from './system';
