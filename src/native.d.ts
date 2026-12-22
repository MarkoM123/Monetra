interface Window {
  MonetraNative?: {
    print(): void;
    save(data: string, extension: string): void;
  };
}
