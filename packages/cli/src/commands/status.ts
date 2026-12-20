import { withSession } from '../client.ts';
import { printMobileStatus, extractAndPrintField } from '../ui.ts';
import chalk from 'chalk';

export async function statusAction(options: {
  json?: boolean;
  field?: string;
  user?: string;
}) {
  try {
    const status = await withSession(async (client) => {
      return client.mobile.status();
    }, options.user);

    if (options.json) return console.log(JSON.stringify(status));
    if (options.field) return extractAndPrintField(status, options.field);

    printMobileStatus(status);
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
}
