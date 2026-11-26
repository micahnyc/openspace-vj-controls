/**
 * Which mapping-file device an OS MIDI port belongs to. Pure, no browser APIs.
 */

/**
 * Alias of the file device matching an OS port name: an exact name first, then a
 * substring (Windows can rename a port, e.g. "2- APC40 mkII"). The substring
 * fallback skips devices whose exact port is connected, so a unit's other ports
 * ("MIDIIN2 (MPK mini IV)") don't take over the main port's mappings.
 */
export function aliasForPort(
  devices: Record<string, { match: string }>,
  portName: string,
  connectedPorts: readonly string[],
): string | undefined {
  const entries = Object.entries(devices);
  const exact = entries.find(([, d]) => d.match === portName);
  if (exact) return exact[0];
  const lower = portName.toLowerCase();
  const present = new Set(connectedPorts);
  return entries.find(([, d]) => !present.has(d.match) && lower.includes(d.match.toLowerCase()))?.[0];
}
