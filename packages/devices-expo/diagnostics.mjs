// Static checks only. Never evaluate caller expressions or report option values.
const targets = [
  {
    name: "createExpoPushNotificationsCapability",
    from: "@absolutejs/devices-expo/push-notifications",
    fields: { onRegistration: "function", onUnregistration: "function" },
  },
];
function inspectDevicesExpo(review, { absent, unknown }) {
  const { call, errors, pending } = review;
  const target = targets.find(
    (entry) => entry.name === call.name && entry.from === call.from,
  );
  for (const [key, kind] of Object.entries(target.fields)) {
    const field = call.argumentField?.(0, key);
    if (!field || field.literal === absent) {
      continue;
    }
    const { literal: value, callback } = field;
    if (value === unknown && callback === unknown) {
      pending.add(key);
      continue;
    }
    const valid = Array.isArray(kind)
      ? kind.includes(value)
      : kind === "function"
        ? callback === true
        : typeof value === kind;
    if (!valid) {
      errors.add(
        "Set " +
          key +
          " to " +
          (Array.isArray(kind) ? "one of " + kind.join(", ") : "a " + kind),
      );
      continue;
    }
  }
  if (call.invalidOptions)
    review.errors.add("Pass Expo push registration hooks in an options object");
  if (
    review.prod &&
    call.callback?.("onRegistration") === true &&
    call.literal("onUnregistration") === absent
  )
    review.warnings.add(
      "Review token removal when Expo unregisters the device",
    );
}
export default {
  contract: 1,
  check(context) {
    if (!context.reviewSource)
      return [
        {
          id: "source",
          label: "devices-expo diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspectDevicesExpo);
  },
};
