import { createRequire } from 'node:module';
import { createContext, type ReactNode } from 'react';

type Renderer = {
  createContainer(...args: unknown[]): unknown;
  updateContainerSync(node: ReactNode, root: unknown, parent: null, callback: null): void;
  flushSyncWork(): void;
  flushPassiveEffects(): boolean;
};

// Use the installed Skia dependency's real React reconciler: no native views are rendered.
const makeRenderer = createRequire(import.meta.url)('react-reconciler') as (
  config: Record<string, unknown>,
) => Renderer;
const noop = () => {};
const hostContext = {};
const renderer = makeRenderer({
  isPrimaryRenderer: false,
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsMicrotasks: true,
  scheduleMicrotask: queueMicrotask,
  scheduleTimeout: setTimeout,
  cancelTimeout: clearTimeout,
  noTimeout: -1,
  getRootHostContext: () => hostContext,
  getChildHostContext: () => hostContext,
  prepareForCommit: () => null,
  resetAfterCommit: noop,
  shouldSetTextContent: () => false,
  createInstance: () => ({}),
  createTextInstance: () => ({}),
  getPublicInstance: (instance: unknown) => instance,
  finalizeInitialChildren: () => false,
  appendInitialChild: noop,
  appendChild: noop,
  appendChildToContainer: noop,
  insertBefore: noop,
  insertInContainerBefore: noop,
  removeChild: noop,
  removeChildFromContainer: noop,
  clearContainer: noop,
  commitUpdate: noop,
  commitTextUpdate: noop,
  resetTextContent: noop,
  detachDeletedInstance: noop,
  getCurrentUpdatePriority: () => 32,
  setCurrentUpdatePriority: noop,
  resolveUpdatePriority: () => 32,
  maySuspendCommit: () => false,
  preloadInstance: () => true,
  startSuspendingCommit: noop,
  suspendInstance: noop,
  waitForCommitToBeReady: () => null,
  NotPendingTransition: null,
  HostTransitionContext: createContext(null),
  resetFormInstance: noop,
});

export function renderHooks(node: ReactNode) {
  const fail = (error: unknown) => {
    throw error;
  };
  const root = renderer.createContainer({}, 1, null, false, null, '', fail, fail, fail, null);
  const flush = () => {
    renderer.flushSyncWork();
    while (renderer.flushPassiveEffects()) renderer.flushSyncWork();
  };
  const update = (next: ReactNode) => {
    renderer.updateContainerSync(next, root, null, null);
    flush();
  };
  update(node);
  return {
    update,
    async settle() {
      for (let pass = 0; pass < 5; pass++) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        flush();
      }
    },
    unmount: () => update(null),
  };
}
