import chalk from 'chalk';
import { withSession } from '../client.ts';
import { printProfile, extractAndPrintField } from '../ui.ts';

export async function profileAction(options: {
  user?: string;
  json?: boolean;
  field?: string;
}) {
  try {
    const profile = await withSession(async (client) => {
      return client.profile.me();
    }, options.user);

    if (options.json) return console.log(JSON.stringify(profile));
    if (options.field) return extractAndPrintField(profile, options.field);
    printProfile(profile);
  } catch (err: any) {
    console.error(chalk.red(`Error: ${err.message}`));
    process.exitCode = 1;
  }
}
