import { loadServerEnv } from '../server/env.ts';
import { scanGmailForClothingOrders } from '../server/gmail-scanner.ts';

loadServerEnv();

async function main() {
  console.log('Scanning connected Gmail for clothing purchase confirmations & returns...');
  const summary = await scanGmailForClothingOrders({ maxMessages: 70 });
  console.log('Gmail scan complete:', summary);
}

main().catch((err) => {
  console.error('Gmail scan failed:', err);
  process.exit(1);
});
