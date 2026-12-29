// Package-owned offline checks. Only static call metadata is inspected.
const targets = [{ from: "@absolutejs/devices", name: "installDeviceAdapter" }];
function inspect(input, { absent, unknown }) {
  function devices(r) {
    choice(r, "runtime", ["web", "ssr", "capacitor", "expo", "test"]);
    r.methods("lifecycle", "getState", "onChange");
    r.methods("links", "getLaunchUrl", "onOpen", "openExternal");
    r.methods("network", "getStatus", "onChange");
    r.methods("platform", "getInfo");
    r.methods("storage", "clear", "get", "keys", "remove", "set");
  }
  function choice(r, key, values) {
    validate(
      r,
      r.get(key),
      key + " (" + values.join(", ") + ")",
      (v) => typeof v === "string" && values.includes(v),
    );
  }
  function validate(r, v, label, valid) {
    if (v === unknown) r.pending.add(label);
    else if (!valid(v)) r.errors.add("Provide " + label);
  }
  devices(input);
}
export default {
  contract: 1,
  check(context) {
    if (!context.reviewSource)
      return [
        {
          id: "source",
          label: "devices diagnostics",
          status: "skip",
          detail: "Use Doctor 0.147.0 or later for package source checks.",
        },
      ];
    return context.reviewSource(targets, inspect);
  },
};
