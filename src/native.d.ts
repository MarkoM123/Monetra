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
