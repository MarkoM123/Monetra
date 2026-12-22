interface Window {
  Capacitor?: { isNativePlatform?: () => boolean };
  MonetraNative?: {
    print(): void;
    save(data: string, extension: string): void;
  };
}
