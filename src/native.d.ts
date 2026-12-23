interface Window {
  Capacitor?: { isNativePlatform?: () => boolean };
  MonetraNative?: {
    print(): void;
    save(data: string, extension: string): void;
  };
}
interface Window {
  BankInbox?: {
    apps(): string;
    status(): string;
    settings(): void;
    configure(on: boolean, apps: string, days: number): boolean;
    batch(): string;
    ack(id: string): void;
  };
}
interface Window {
  LedgerVault?: {
    seal(label: string, value: string): string | null;
    open(label: string, value: string): string | null;
  };
}
interface Window {
  MonetraUpdates?: { check(): void; report(): string };
}
interface Window {
  MonetraRates?: { start(date: string): boolean; read(): string };
}
