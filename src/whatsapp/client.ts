import qrcode from "qrcode-terminal";
import whatsapp from "whatsapp-web.js";

const { Client, LocalAuth } = whatsapp;

export function createWhatsAppClient(): InstanceType<typeof Client> {
  return new Client({
    authStrategy: new LocalAuth({ dataPath: ".wwebjs_auth" }),
    puppeteer: {
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    },
  });
}

export function attachClientLogging(client: InstanceType<typeof Client>): void {
  client.on("qr", (qr) => {
    console.log("Scan this QR code with WhatsApp (Linked Devices):");
    qrcode.generate(qr, { small: true });
  });

  client.on("authenticated", () => {
    console.log("WhatsApp authenticated");
  });

  client.on("ready", () => {
    console.log("WhatsApp bot is ready");
  });

  client.on("auth_failure", (message) => {
    console.error("WhatsApp authentication failed:", message);
  });

  client.on("disconnected", (reason) => {
    console.warn("WhatsApp disconnected:", reason);
  });
}
