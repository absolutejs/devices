// Review adapter wiring without loading native plugins or reading device data.
const root = "@absolutejs/devices-capacitor";
const capabilities = {
  Camera: [
    "camera",
    ["takePhoto"],
    { camera: ["checkPermissions", "requestPermissions", "takePhoto"] },
  ],
  Photos: ["camera", ["pick"], { camera: ["chooseFromGallery"] }],
  Clipboard: ["clipboard", ["writeText"], { clipboard: ["read", "write"] }],
  Documents: [
    "documents",
    ["pick", "open", "export"],
    {
      filesystem: ["writeFile", "deleteFile"],
      fileViewer: ["openDocumentFromLocalPath"],
      share: ["share"],
    },
  ],
  Haptics: [
    "haptics",
    ["impact", "notification"],
    { haptics: ["impact", "notification", "vibrate", "selectionChanged"] },
  ],
  Keyboard: ["keyboard", ["onChange"], { keyboard: ["addListener", "hide"] }],
  LocalNotifications: [
    "local-notifications",
    ["schedule", "cancel", "onAction", "onReceived"],
    {
      localNotifications: [
        "schedule",
        "cancel",
        "addListener",
        "getPending",
        "checkPermissions",
        "requestPermissions",
      ],
    },
  ],
  Location: [
    "location",
    ["current", "watch"],
    {
      geolocation: [
        "getCurrentPosition",
        "watchPosition",
        "clearWatch",
        "checkPermissions",
        "requestPermissions",
      ],
    },
  ],
  PushNotifications: [
    "push-notifications",
    ["onAction", "onReceived"],
    {
      pushNotifications: [
        "addListener",
        "register",
        "unregister",
        "checkPermissions",
        "requestPermissions",
      ],
    },
  ],
  Share: ["share", ["share"], { share: ["share", "canShare"] }],
  SystemBars: [
    "system-bars",
    ["setVisible", "setAppearance"],
    { systemBars: ["show", "hide", "setStyle"] },
  ],
};
const targets = Object.entries(capabilities).map(([key, [entry, methods]]) => ({
  name: "createCapacitor" + key + "Capability",
  from: root + "/" + entry,
  methods,
}));
targets.push({
  name: "createCapacitorSecureStorage",
  from: root,
  methods: ["get", "set", "remove", "withLock"],
});
for (const name of [
  "createCapacitorDeviceAdapter",
  "installCapacitorDeviceAdapter",
  "installCapacitorDeviceAdapterIfNative",
])
  targets.push({ name, from: root });
function inspectDevicesCapacitor(r, { absent, unknown }) {
  const { get, call, errors, pending, prod, warnings } = r;
  const key = call.name.slice("createCapacitor".length, -"Capability".length);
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
  function bindings(prefix, plugins) {
    r.methods(
      prefix + "capacitor",
      "getPlatform",
      "isNativePlatform",
      "isPluginAvailable",
    );
    for (const [plugin, hooks] of Object.entries(plugins))
      r.methods(prefix + plugin, ...hooks);
  }
  if (!method) {
    if (get("$self") !== absent && !r.object("$self")) return;
    if (call.name === "createCapacitorSecureStorage") {
      r.optionalText("prefix");
      if (get("plugin") !== absent)
        r.methods(
          "plugin",
          "status",
          "keys",
          "clear",
          "get",
          "set",
          "remove",
          "acquireLease",
          "releaseLease",
        );
    } else if (call.from === root) {
      r.optionalText("storagePrefix");
      if (get("bindings") !== absent && r.object("bindings"))
        bindings("bindings.", {
          app: [
            "getInfo",
            "getLaunchUrl",
            "addListener",
            "getState",
            "getAppLanguage",
            "toggleBackButtonHandler",
          ],
          network: ["addListener", "getStatus"],
          preferences: ["get", "set", "remove", "keys"],
          browser: ["open"],
        });
      for (const name of Object.keys(capabilities)) {
        const field = name[0].toLowerCase() + name.slice(1);
        if (get(field) !== absent) r.methods(field, "capability");
      }
      if (get("secureStorage") !== absent)
        r.methods(
          "secureStorage",
          "get",
          "set",
          "remove",
          "keys",
          "clear",
          "capability",
        );
    } else if (key === "PushNotifications") {
      r.callback("onRegistration", true);
      r.callback("onUnregistration", true);
      r.limit("registrationTimeoutMs");
      if (
        prod &&
        get("onRegistration") !== absent &&
        get("onUnregistration") === absent
      )
        warnings.add(
          "Pair backend registration with onUnregistration for sign-out",
        );
      if (get("bindings") !== absent && r.object("bindings"))
        bindings("bindings.", capabilities[key][2]);
    } else if (get("$self") !== absent) bindings("", capabilities[key][2]);
    return;
  }
  const input = get("$self");
  if (call.name === "createCapacitorSecureStorage") {
    r.text("$self");
    if (method === "withLock") {
      const cb = call.argumentCallback(1);
      if (cb === unknown) pending.add("lock callback");
      else if (cb !== true) errors.add("Provide a lock callback");
    }
    if (method === "set") {
      const value = call.argumentLiteral(1);
      if (value === unknown) pending.add("value");
      else if (typeof value !== "string") errors.add("Supply a string value");
    }
    return;
  }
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
  if (method === "pick") r.limit("limit");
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
          label: "devices-capacitor diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspectDevicesCapacitor);
  },
};
