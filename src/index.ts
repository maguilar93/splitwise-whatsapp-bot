import { attachClientLogging, createWhatsAppClient } from "./whatsapp/client.js";
import { registerMessageHandlers } from "./whatsapp/handlers.js";

async function main(): Promise<void> {
  const client = createWhatsAppClient();
  attachClientLogging(client);
  registerMessageHandlers(client);

  console.log("Starting WhatsApp Splitwise bot...");
  await client.initialize();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
