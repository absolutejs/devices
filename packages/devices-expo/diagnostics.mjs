// Inspect public Expo and bridge inputs without importing React Native.
const root = "@absolutejs/devices-expo";
const camera = [
  "getCameraPermissionsAsync",
  "getMediaLibraryPermissionsAsync",
  "getPendingResultAsync",
  "launchCameraAsync",
  "launchImageLibraryAsync",
  "requestCameraPermissionsAsync",
  "manipulateAsync",
];
const capabilities = {
  Camera: ["camera", ["takePhoto"], camera],
  Photos: ["camera", ["pick"], camera],
  Clipboard: [
    "clipboard",
    ["writeText"],
    ["hasStringAsync", "getStringAsync", "setStringAsync"],
  ],
  Documents: ["documents", ["pick", "open", "export"], []],
  Haptics: [
    "haptics",
    ["impact", "notification"],
    ["impactAsync", "notificationAsync", "selectionAsync"],
  ],
  Keyboard: [
    "keyboard",
    ["onChange"],
    ["addListener", "dismiss", "isVisible", "metrics"],
  ],
  LocalNotifications: [
    "local-notifications",
    ["schedule", "cancel", "onAction", "onReceived"],
    [],
  ],
  Location: [
    "location",
    ["current", "watch"],
    [
      "getCurrentPositionAsync",
      "getLastKnownPositionAsync",
      "getForegroundPermissionsAsync",
      "requestForegroundPermissionsAsync",
      "watchPositionAsync",
    ],
  ],
  PushNotifications: ["push-notifications", ["onAction", "onReceived"], []],
  Share: ["share", ["share"], ["share"]],
  SystemBars: [
    "system-bars",
    ["setVisible", "setAppearance"],
    [
      "setNavigationAppearance",
      "setNavigationVisible",
      "setStatusAppearance",
      "setStatusVisible",
    ],
  ],
};
const targets = Object.entries(capabilities).map(([key, [entry, methods]]) => ({
  name: "createExpo" + key + "Capability",
  from: root + "/" + entry,
  methods,
}));
for (const name of ["createExpoDeviceAdapter", "installExpoDeviceAdapter"])
  targets.push({ name, from: root });
for (const name of [
  "createExpoDevicesBridgeHost",
  "createExpoWebViewDeviceAdapter",
  "installExpoWebViewDeviceAdapter",
])
  targets.push({ name, from: root + "/bridge" });
const fields = Object.keys(capabilities).map(
  (name) => name[0].toLowerCase() + name.slice(1),
);
function inspectDevicesExpo(r, { absent, unknown }) {
  const { get, call, errors, pending, prod, warnings } = r;
  const key = call.name.slice("createExpo".length, -"Capability".length);
  const method = call.method;
  function choice(value, allowed, label) {
    if (value === unknown) pending.add(label);
    else if (!allowed.includes(value)) errors.add("Check " + label);
  }
  function timing(value, label, zero = false) {
    if (value === absent) return;
    if (value === unknown) pending.add(label);
    else if (!Number.isFinite(value) || (zero ? value < 0 : value <= 0))
      errors.add("Check " + label + " in milliseconds");
  }
  if (!method) {
    if (call.from === root + "/bridge") {
      if (!r.object("$self")) return;
      if (call.name === "createExpoDevicesBridgeHost") {
        r.methods("platform", "getInfo");
        r.methods("lifecycle", "getState", "onChange");
        r.callback("lifecycle.onResume", true);
        r.methods("links", "getLaunchUrl", "onOpen", "openExternal");
        r.methods("network", "getStatus", "onChange");
        r.methods("storage", "get", "set", "remove", "keys", "clear");
        const emit = call.argumentCallback(1);
        if (emit === unknown) pending.add("event emitter");
        else if (emit !== true) errors.add("Supply an event emitter");
      } else {
        r.callback("request");
        r.callback("on");
        const list = call.argumentMembers(1, "$self", "list");
        if (!list) {
          if (call.argumentLiteral(1) === unknown) pending.add("capabilities");
          else errors.add("Supply the bridge capability list");
        } else
          for (const item of list)
            choice(item.literal("$self"), fields, "bridge capability");
      }
      return;
    }
    if (key === "Documents" || key === "LocalNotifications") {
      if (get("$self") !== absent)
        warnings.add(
          "This factory ignores arguments. Configure the operation on the capability",
        );
      return;
    }
    if (get("$self") !== absent && !r.object("$self")) return;
    if (call.from === root) {
      r.optionalText("storagePrefix");
      r.callback("takeActivityResultCancellation", true);
      for (const field of fields)
        if (get(field) !== absent) r.methods(field, "capability");
    } else if (key === "PushNotifications") {
      r.callback("onRegistration", true);
      r.callback("onUnregistration", true);
      if (
        prod &&
        get("onRegistration") !== absent &&
        get("onUnregistration") === absent
      )
        warnings.add(
          "Pair backend registration with onUnregistration for sign-out",
        );
    } else if (get("$self") !== absent) {
      for (const fn of capabilities[key][2]) r.callback(fn);
      if (key === "SystemBars") r.text("os");
    }
    return;
  }
  const input = get("$self");
  if (method === "cancel") {
    const items = call.members("$self", "list");
    if (!items) {
      if (input === unknown && !call.objectLiteral("$self"))
        pending.add("notification ids");
      else errors.add("Supply an array of notification ids");
    } else
      for (const item of items) {
        const id = item.literal("$self");
        if (id === unknown) pending.add("notification id");
        else if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
          errors.add("Use positive signed 32-bit notification ids");
      }
    return;
  }
  if (
    method === "onChange" ||
    method === "onAction" ||
    method === "onReceived" ||
    method === "watch"
  ) {
    r.callback("$self");
    if (method === "watch")
      for (const k of [
        "intervalMs",
        "minimumUpdateIntervalMs",
        "timeoutMs",
        "maximumAgeMs",
      ])
        timing(call.argumentLiteral(1, k), k, k === "maximumAgeMs");
    return;
  }
  if (key === "Haptics") {
    if (input !== absent)
      choice(
        input,
        method === "impact"
          ? ["light", "medium", "heavy"]
          : ["success", "warning", "error"],
        method,
      );
    return;
  }
  if (key === "SystemBars") {
    choice(
      input,
      method === "setVisible" ? [true, false] : ["automatic", "dark", "light"],
      method,
    );
    const bar = call.argumentLiteral(1);
    if (bar !== absent) choice(bar, ["status", "navigation", "all"], "bar");
    return;
  }
  if (method === "writeText") {
    if (input === unknown) pending.add("text");
    else if (typeof input !== "string")
      errors.add("Write a string to the clipboard");
    return;
  }
  if (input === absent && ["pick", "takePhoto", "current"].includes(method))
    return;
  if (!r.object("$self")) return;
  if (method === "pick") {
    r.limit("limit");
    r.range("limit", 100);
  }
  if (key === "Camera" || key === "Photos") {
    if (get("transform") !== absent && r.object("transform")) {
      for (const dim of ["transform.width", "transform.height"]) {
        r.required(dim);
        r.limit(dim);
      }
      r.limit("transform.quality", 0);
      r.range("transform.quality", 100, 0);
    }
  } else if (key === "Documents") {
    r.limit("maximumBytes");
    if (method !== "pick") {
      r.text("name");
      r.required("content");
      if (
        typeof get("name") === "string" &&
        /^\.{1,2}$|[/\\\x00-\x1f\x7f]/.test(get("name"))
      )
        errors.add("Use a leaf document name");
    }
  } else if (key === "Location") {
    timing(get("maximumAgeMs"), "maximumAgeMs", true);
    timing(get("timeoutMs"), "timeoutMs");
    if (get("accuracy") !== absent)
      choice(get("accuracy"), ["balanced", "high"], "accuracy");
  } else if (key === "Share") {
    const fields = ["title", "text", "dialogTitle", "url"];
    if (fields.every((k) => get(k) === absent))
      errors.add("Supply share content");
    for (const k of fields) r.optionalText(k);
    r.endpoint("url");
  } else if (method === "schedule") {
    r.required("id");
    r.limit("id");
    r.range("id", 2147483647);
    for (const [field, max] of [
      ["title", 200],
      ["body", 4000],
    ]) {
      r.text(field);
      if (typeof get(field) === "string" && get(field).length > max)
        errors.add("Shorten " + field);
    }
    if (get("data") !== absent && r.object("data")) {
      const entries = call.members("data", "registry");
      if (!entries) pending.add("notification data");
      else {
        if (entries.length > 32)
          errors.add("Use at most 32 notification data fields");
        for (const item of entries) {
          const value = item.literal("$self");
          if (value === unknown) pending.add("notification data");
          else if (
            !item.name ||
            item.name.length > 128 ||
            typeof value !== "string" ||
            value.length > 4000
          )
            errors.add("Use short nonempty keys and string notification data");
        }
      }
    }
    const at = get("scheduledAtMs");
    if (at === unknown) pending.add("scheduledAtMs");
    else if (
      at !== absent &&
      (!Number.isFinite(at) || Math.abs(at) > 8640000000000000)
    )
      errors.add("Provide a valid scheduledAtMs");
  }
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
