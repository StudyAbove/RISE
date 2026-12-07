/** "123456" → "123 456", easier to read and type. */
export function formatPairingCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

/** "1 2 3 4 5 6", so VoiceOver reads each digit. */
export function spellPairingCode(code: string) {
  return code.split('').join(' ');
}
