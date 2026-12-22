import { Capacitor, registerPlugin } from "@capacitor/core";
const documents = registerPlugin<{
  save(o: { body: string; extension: string }): Promise<void>;
  print(): Promise<void>;
}>("MonetraDocuments");
export const nativeIOS = () => Capacitor.getPlatform() === "ios";
export function printReport() {
  if (window.MonetraNative) window.MonetraNative.print();
  else if (nativeIOS()) void documents.print().catch((e) => alert(String(e)));
  else window.print();
}
export function saveIOS(body: string, extension: string) {
  return documents.save({ body, extension });
}
