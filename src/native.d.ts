interface Window {
  Capacitor?: { isNativePlatform?: () => boolean };
  MonetraNative?: {
buildInfo?():string;
    print(): void;
    isPlay?(): boolean;
    privacy?(language: string): void;
    save(data: string, extension: string): void;
  };
}
interface Window {
  BankInbox?: {
    apps(): string;
    status(): string;
    settings(language: string): void;
    settingsChannel?(channel: "sms" | "push", language: string): void;
    withdrawChannel?(channel: "sms" | "push"): void;
    configurePlay?(
      smsOn: boolean,
      pushOn: boolean,
      apps: string,
      days: number,
    ): boolean;
    withdraw?(): void;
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
