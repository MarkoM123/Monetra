interface Window {
  Capacitor?: { isNativePlatform?: () => boolean };
  MonetraNative?: {
    protect?(): void;
    requestLocalReset?(lang: string): void;
    available?(): boolean;
    canPrompt?(): boolean;
    cancelAuthentication?(nonce: string): void;
    authenticate?(
      nonce: string,
      enroll: boolean,
      credential: boolean,
      lang: string,
    ): void;
    sessionCapture?(lang: string): void;
    resumeCapture?(): void;
    screenshotMode?(lang: string): void;
    buildInfo?(): string;
    print(): void;
    isPlay?(): boolean;
    privacy?(language: string): void;
    save(data: string, extension: string): void;
  };
}
interface Window {
  BankInbox?: {
    previewMode?(): string;
    setPreviewMode?(mode: string, lang: string): void;
    localNotice?(channel: string, key: string, lang: string): void;
    notificationSettings?(lang: string): void;
    testNotification?(lang: string): void;
    enableReviewAlerts?(lang: string): void;
    debitAlerts?(enabled: boolean, lang: string): void;
    alerts?(enabled: boolean, minutes: number, lang: string): void;
    project?(rows: string): void;
    review?(): string;
    mismatch?(account: string, event: string): void;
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
    validBatch?(ids: string): boolean;
    ackEvent?(id: string, state: string, noticeId: string, allowPreview: boolean): void;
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
  monetraAuth?: (nonce: string, ok: boolean) => void;
}
interface Window {
  FamilyFolder?: {
    choose(): void;
    stop(): void;
    exchange(
      nonce: string,
      prefix: string,
      suffix: string,
      data: string | null,
    ): void;
  };
  familyReply?: (nonce: string, result: string | null) => void;
}
