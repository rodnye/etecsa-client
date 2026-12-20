import { input, password as passwordPrompt } from '@inquirer/prompts';
import { EtecsaClient } from '@rodny/etecsa-core';
import ora from 'ora';
import chalk from 'chalk';
import { saveUser, resolveUser, validateAlias } from '../session.ts';

export async function loginAction(options: {
  user?: string;
  pass?: string;
  alias?: string;
}) {
  const username =
    options.user ||
    (await input({
      message: 'Usuario (Teléfono +53...):',
    }));

  const pass =
    options.pass ||
    (await passwordPrompt({
      message: 'Contraseña:',
      mask: '*',
    }));

  const alias = options.alias?.trim() || undefined;
  if (alias) {
    const error = validateAlias(alias, resolveUser(username) ?? username);
    if (error) {
      console.error(chalk.red(error));
      process.exit(1);
    }
  }

  const spinner = ora('Iniciando y guardando sesión...').start();

  try {
    const client = new EtecsaClient();
    await client.init();
    await client.auth.login({ user: username, pass });

    const cookies = client.auth.save();
    saveUser(username, pass, cookies, alias);

    spinner.succeed(
      chalk.green(
        `Sesión guardada para ${chalk.bold(username)}${alias ? ` (${alias})` : ''}.`,
      ),
    );
  } catch (err: any) {
    spinner.fail(chalk.red(err.message || 'Error al iniciar sesión.'));
    process.exit(1);
  }
}
