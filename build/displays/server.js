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
var server_exports = {};
__export(server_exports, {
  ortszeit: () => ortszeit,
  starteServer: () => starteServer
});
module.exports = __toCommonJS(server_exports);
var import_anmeldung = require("../basis/anmeldung");
var import_heimnetz = require("../basis/heimnetz");
var import_kern = require("../basis/kern");
var import_kopplung = require("../basis/kopplung");
var import_schutz = require("../basis/schutz");
var import_zertifikat = require("../basis/zertifikat");
var import_anmeldetypen = require("./anmeldetypen");
var import_ankuendigung = require("./ankuendigung");
var import_codekopplung = require("./codekopplung");
var import_dienst = require("./dienst");
const ortszeit = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function starteServer(o) {
  var _a, _b;
  const pruefer = (0, import_dienst.displayPruefer)((_a = o.versionen) != null ? _a : import_anmeldetypen.VERSIONEN);
  const sperrliste = new import_schutz.Sperrliste(o.grenzen);
  const kopplung = new import_kopplung.Kopplung(o.grenzen);
  const fehlversuch = (adresse) => {
    if (sperrliste.fehlversuch(adresse, Date.now())) {
      o.log.warn(`Adresse ${(0, import_schutz.sperrbereich)(adresse)} nach wiederholten Fehlversuchen gesperrt`);
    }
  };
  const dienst = new import_dienst.Dienst({
    adapterId: o.adapterId,
    ablage: o.ablage,
    kopplung,
    log: o.log,
    zeitzone: (_b = o.zeitzone) != null ? _b : ortszeit,
    grenzen: o.grenzen,
    beobachter: o.beobachter,
    versionen: o.versionen
  });
  const codekopplung = new import_codekopplung.Codekopplung({
    adapterId: o.adapterId,
    fingerabdruck: Buffer.from((0, import_zertifikat.fingerabdruck)(o.identitaet.zertifikat), "base64url"),
    pruefer,
    log: o.log,
    geaendert: o.wartendeGeaendert
  });
  const anmeldung = new import_anmeldung.Anmeldung({
    pruefer,
    kopplung,
    fehlversuch,
    ziel: dienst,
    log: o.log,
    gegenstelle: import_anmeldetypen.GEGENSTELLE,
    weitere: { anfrage: (v, n) => codekopplung.behandle(v, n) }
  });
  const kern = new import_kern.Kern({
    identitaet: o.identitaet,
    log: o.log,
    gesperrt: (adresse) => sperrliste.gesperrt(adresse, Date.now()),
    fehlversuch,
    verbunden: (v) => anmeldung.begruesse(v),
    grenzen: o.grenzen,
    pfad: import_anmeldetypen.PFAD,
    tls: "1.2"
  });
  const heimnetz = new import_heimnetz.Heimnetz({
    port: o.port,
    fuer: "Displays",
    nimm: (strom, herkunft) => kern.nimm(strom, herkunft),
    log: o.log,
    zustand: o.zustand
  });
  heimnetz.starte();
  const mdns = o.ankuendigen ? (0, import_ankuendigung.kuendigeAn)(o.adapterId, o.port, o.log) : void 0;
  return {
    kopplung,
    codekopplung,
    dienst,
    heimnetz,
    beende: async () => {
      kopplung.brichAb();
      await (mdns == null ? void 0 : mdns.beende());
      heimnetz.beende();
      await kern.beende();
    }
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ortszeit,
  starteServer
});
//# sourceMappingURL=server.js.map
