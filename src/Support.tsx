import { useState } from "react";
import { useApp } from "./ui";
import { status } from "./Inbox";

export function buildLabel() {
  const value = window.MonetraNative?.buildInfo?.();
  return value?.match(/^\d+(?:\.\d+){1,3}(?:-[a-zA-Z]+)? \(\d+\)/)?.[0]
    ?? (window.MonetraNative ? "Monetra · Android" : "Monetra · Web");
}
export function diagnosticText() {
  const s = status();
  // The bridge also contains application IDs, senders and event times.
  // Only boolean flags and a version number may cross the clipboard boundary.
  return JSON.stringify({
    version: buildLabel(),
    capture: !!window.BankInbox,
    sms: s.smsOn === true,
    smsPermission: s.smsGranted === true,
    push: s.pushOn === true,
    pushPermission: s.pushGranted === true,
    connected: s.connected === true,
    queueError: s.error === true,
  }, null, 2);
}

export function Support() {
  const { l } = useApp();
  const [topic, setTopic] = useState("0");
  const [preview, prepare] = useState("");
  const [feedback, tell] = useState("");
  const topics = [
    l("Otključavanje", "Unlocking"),
    l("Bankarske poruke", "Bank messages"),
    l("Saldo i prenosi", "Balance and transfers"),
    l("Analiza", "Insights"),
    l("Porodični budžet", "Household"),
    l("Drugo", "Other"),
  ];
  return <>
    <details className="frequent">
      <summary>{l("Česta pitanja", "Frequently asked questions")}</summary>
      <details>
        <summary>{l("Kako da uključim otključavanje licem?", "How do I enable face unlock?")}</summary>
        <p>{l(
          "U profilu otvori PIN, biometrija i zaključavanje. Izaberi Uključi biometriju. Monetra PIN je opcioni. Pri sledećem otvaranju Android sam pokreće proveru. Telefon bira podržano lice ili otisak. Ako otkažeš, koristi zaključavanje uređaja ili podešeni Monetra PIN.",
          "Open PIN, biometrics and lock in Profile. Choose Enable biometrics. A Monetra PIN is optional. Android prompts automatically at the next locked launch and selects a supported face or fingerprint. Cancel to use your device lock or configured Monetra PIN.",
        )}</p>
      </details>
      <details>
        <summary>{l("Zašto kupovina čeka potvrdu?", "Why is my purchase awaiting confirmation?")}</summary>
        <p>{l(
          "U profilu proveri rad automatizacije, dozvole i vezu kartice sa računom. Kada se SMS i obaveštenje odnose na istu kupovinu, poveži poruku sa postojećim zapisom. Pre potvrde uporedi iznos, valutu i stanje.",
          "Check service health, permissions and card mapping in Profile. If an SMS and notification refer to the same purchase, link the message to the existing entry. Compare the amount, currency and balance first.",
        )}</p>
      </details>
      <details>
        <summary>{l("Šta ako saldo nije tačan?", "What if my balance is wrong?")}</summary>
        <p>{l(
          "Otvori račun i uporedi prijavljeno stanje sa evidencijom. Proveri rezervacije, prenose i provizije. U istoriji provera možeš da poništiš poslednju korekciju dok nema novije provere.",
          "Open the account and compare the reported and recorded balances. Check holds, transfers and fees. In Check history you can undo the last adjustment until another check is made.",
        )}</p>
      </details>
    </details>
    <details className="reportIssue" onToggle={(e) => {
      if (!e.currentTarget.open) { prepare(""); tell(""); }
    }}>
      <summary>{l("Prijavi problem", "Report an issue")}</summary>
      <p>{l(
        "Izaberi oblast i pregledaj podatke pre kopiranja. Po želji pošalji opis koraka i kopirani tekst na adresu ispod. Izostavi PIN, brojeve računa, SMS i slike sa ličnim podacima.",
        "Select a topic and review the preview before copying. You can send the steps and copied text to the address below. Leave out PINs, account numbers, messages and screenshots with personal details.",
      )}</p>
      <strong>markomilinkovic10@gmail.com</strong>
      <label>{l("Oblast", "Topic")}
        <select value={topic} onChange={(e) => { setTopic(e.target.value); prepare(""); tell(""); }}>
          {topics.map((t, i) => <option key={i} value={i}>{t}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => {
        prepare("Monetra · " + topics[Number(topic)] + "\n" + diagnosticText());
        tell("");
      }}>{l("Prikaži prijavu", "Preview report")}</button>
      {preview && <>
        <pre>{preview}</pre>
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(preview);
            tell(l("Kopirano. Ništa nije poslato.", "Copied. Nothing was sent."));
          } catch {
            tell(l("Označi i kopiraj tekst iz pregleda.", "Select and copy the preview text."));
          }
        }}>{l("Kopiraj prijavu", "Copy report")}</button>
        <p role="status">{feedback}</p>
      </>}
    </details>
  </>;
}
