// N3 (docs/enterprise-network-lab-tool-design.md §13) — «مختبر الشبكات»: the CABLE a connection needs, and the ports a drag offers first.
//
// Presentation and convenience only: the simulator connects any two free ports the validator accepts (validateLabConfig), so the cable
// type is never stored and never changes what a ping does. It is the textbook rule the learner is taught:
//   • two serial ports → a serial cable (DCE / DTE) between two routers;
//   • unlike devices (switch / hub / access point  ↔  router / PC / laptop / server) → a straight-through cable;
//   • like devices (switch ↔ switch, switch ↔ hub, router ↔ router, router ↔ PC, PC ↔ PC …) → a crossover cable.
// No storage, no network, no timers.
import { isSerialPort } from "./netLabModel";

export type LabCableKind = "straight" | "crossover" | "serial";
export const LAB_CABLE_KINDS: readonly LabCableKind[] = Object.freeze(["straight", "crossover", "serial"]);
export const CABLE_TEXT: Readonly<Record<LabCableKind, string>> = Object.freeze({
  straight: "كابل مستقيم (Straight-through)",
  crossover: "كابل متقاطع (Crossover)",
  serial: "كابل تسلسلي (Serial DCE/DTE)",
});
/** The devices that forward frames on layer 2 (their ports cross the pairs internally, as an MDI-X port does). */
const SWITCHING: ReadonlySet<string> = new Set(["switch", "hub", "ap"]);

/** The cable two ends need: serial when both ports are serial, straight between unlike devices, crossover between like devices. */
export function cableKind(aKind: string, aPort: string, bKind: string, bPort: string): LabCableKind {
  if (isSerialPort(aPort) || isSerialPort(bPort)) return "serial";
  return SWITCHING.has(aKind) === SWITCHING.has(bKind) ? "crossover" : "straight";
}

/** The ports of `b` that fit a cable whose other end is `aPort` (a serial port takes a serial port only, and an Ethernet port an Ethernet one). */
export const matchingPorts = (aPort: string, bPorts: readonly string[]): string[] =>
  !aPort ? [...bPorts] : bPorts.filter(p => isSerialPort(p) === isSerialPort(aPort));

/**
 * The pair of free ports a dragged connection proposes first: the first free Ethernet port on each side; when one side has no free
 * Ethernet port, the first free serial port on each side (two routers). null when the two devices have no pair of matching free ports.
 */
export function proposePorts(aPorts: readonly string[], bPorts: readonly string[]): { ap: string; bp: string } | null {
  for (const serial of [false, true]) {
    const a = aPorts.find(p => isSerialPort(p) === serial), b = bPorts.find(p => isSerialPort(p) === serial);
    if (a && b) return { ap: a, bp: b };
  }
  return null;
}
