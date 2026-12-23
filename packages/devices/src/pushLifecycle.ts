import { DeviceError } from "./contracts";

/** Serialize callbacks and invalidate queued token work immediately on disable. */
export function createDevicePushLifecycle(allowed: () => Promise<boolean>) {
  let generation = 0,
    tail = Promise.resolve(),
    pending = false;
  const queue = (work: () => Promise<void>) => {
    const next = tail.then(work);
    tail = next.catch(() => {});
    return next;
  };
  return {
    enable(
      work: (
        check: () => Promise<void>,
        rotate: (callback: () => Promise<void>) => void,
      ) => Promise<void>,
    ) {
      const ticket = ++generation;
      const check = async () => {
        if (
          pending ||
          ticket !== generation ||
          !(await allowed()) ||
          ticket !== generation
        )
          throw new DeviceError(
            "permission-required",
            "Current push permission and active registration required.",
          );
      };
      return queue(async () => {
        await check();
        await work(check, (callback) => {
          if (ticket !== generation) return;
          void queue(async () => {
            await check();
            await callback();
            await check();
          }).catch(() => {
            if (ticket === generation) {
              pending = true;
              generation++;
            }
          });
        });
      });
    },
    disable(work: () => Promise<void>) {
      ++generation;
      pending = true;
      return queue(async () => {
        await work();
        pending = false;
      });
    },
  };
}
