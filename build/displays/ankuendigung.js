"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var ankuendigung_exports = {};
__export(ankuendigung_exports, {
  DIENSTTYP: () => DIENSTTYP,
  kuendigeAn: () => kuendigeAn
});
module.exports = __toCommonJS(ankuendigung_exports);
var import_bonjour_service = require("bonjour-service");
const DIENSTTYP = "myzel-displays";
function kuendigeAn(adapterId, port, log) {
  let bonjour;
  try {
    bonjour = new import_bonjour_service.Bonjour({}, (fehler) => log.warn(`mDNS: ${fehler.message}`));
    const dienst = bonjour.publish({
      name: `Myzel Displays ${adapterId.slice(0, 6)}`,
      type: DIENSTTYP,
      protocol: "tcp",
      port,
      txt: { v: "1", a: adapterId }
    });
    dienst.on("error", (fehler) => log.warn(`mDNS-Ank\xFCndigung: ${fehler.message}`));
    log.info(`Displays finden den Adapter per mDNS (_${DIENSTTYP}._tcp)`);
  } catch (fehler) {
    log.warn(`mDNS-Ank\xFCndigung nicht m\xF6glich: ${fehler.message}`);
    return void 0;
  }
  return {
    beende: () => new Promise((resolve) => {
      bonjour.unpublishAll(() => {
        bonjour.destroy();
        resolve();
      });
    })
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DIENSTTYP,
  kuendigeAn
});
//# sourceMappingURL=ankuendigung.js.map
