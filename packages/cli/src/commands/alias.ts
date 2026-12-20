import { select } from '@inquirer/prompts';
import { createInterface } from 'node:readline';
import chalk from 'chalk';
import { store, resolveUser, setAlias, formatUserLabel } from '../session.ts';

function askPrefilled(message: string, prefill: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.once('SIGINT', () => {
      rl.close();
      reject(new Error('Cancelado.'));
    });
    rl.question(message, (answer) => {
      rl.close();
      resolve(answer);
    });
    if (prefill) rl.write(prefill);
  });
}

export async function aliasAction(
  userArg?: string,
  aliasArg?: string,
  options: { remove?: boolean } = {},
) {
  try {
    const users = store.get('users');
    const usernames = Object.keys(users);

    if (usernames.length === 0) {
      console.log(
        chalk.yellow('No hay usuarios guardados. Usa `etecsa login` primero.'),
      );
      return;
    }

    // 1. Cuenta con la que se va a trabajar
    let key: string | null;
    if (userArg) {
      key = resolveUser(userArg);
      if (!key) {
        throw new Error(
          `El usuario ${userArg} no existe. Usa \`etecsa list\` para ver los guardados.`,
        );
      }
    } else {
      key = await select({
        message: 'Selecciona la cuenta a la que asignar un alias:',
        choices: usernames.map((u) => ({
          name: formatUserLabel(u, users[u]?.alias),
          value: u,
        })),
      });
    }

    const current = users[key]?.alias ?? '';

    // 2. Nuevo valor del alias
    let next: string;
    if (options.remove) {
      next = '';
    } else if (aliasArg !== undefined) {
      next = aliasArg.trim();
    } else {
      const answer = await askPrefilled(
        chalk.cyan('? ') +
          `Alias para ${chalk.bold(key)} ${chalk.gray('(vacío para eliminar)')}: `,
        current,
      );
      next = answer.trim();
    }

    // 3. Aplicar
    if (next === current) {
      console.log(chalk.gray('Sin cambios.'));
      return;
    }

    if (next === '') {
      setAlias(key, null);
      console.log(chalk.green(`Alias eliminado de ${chalk.bold(key)}.`));
      return;
    }

    setAlias(key, next);
    console.log(
      chalk.green(`Alias guardado: ${chalk.bold(formatUserLabel(key, next))}`),
    );
  } catch (err: any) {
    if (err?.name === 'ExitPromptError') return; // Ctrl+C en el selector
    console.error(chalk.red(err.message));
    process.exitCode = 1;
  }
}
