export const vault = () =>
  typeof window === "undefined" ? undefined : window.LedgerVault;
export function unseal(label: string, token: string) {
  const value = vault()?.open(label, token);
  if (!value) throw Error("Keystore unavailable or record invalid");
  return value;
}
export function seal(label: string, value: string) {
  const token = vault()?.seal(label, value);
  if (!token || unseal(label, token) !== value)
    throw Error("Secure write failed");
  return token;
}
