import { select } from '@inquirer/prompts';
import { store, setActiveUser, formatUserLabel } from '../session.ts';
import chalk from 'chalk';

export async function useAction(targetUser?: string) {
  const users = store.get('users');
  const usernames = Object.keys(users);

  if (usernames.length === 0) {
    console.log(
      chalk.yellow('No hay usuarios guardados. Usa `etecsa login` primero.'),
    );
    return;
  }

  let selectedUser = targetUser;

  if (!selectedUser) {
    const active = store.get('activeUser');
    try {
      selectedUser = await select({
        message: 'Selecciona el usuario activo:',
        choices: usernames.map((u) => {
          const label = formatUserLabel(u, users[u]?.alias);
          return {
            name: u === active ? `${label} [actual]` : label,
            value: u,
          };
        }),
      });
    } catch (err: any) {
      if (err?.name === 'ExitPromptError') return;
      throw err;
    }
  }

  try {
    const key = setActiveUser(selectedUser!);
    const alias = store.get('users')[key]?.alias;
    console.log(
      chalk.green(
        `Usuario activo cambiado a: ${chalk.bold(formatUserLabel(key, alias))}`,
      ),
    );
  } catch (err: any) {
    console.error(chalk.red(err.message));
    process.exitCode = 1;
  }
}
