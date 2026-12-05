/**
 * Credenciais da conta de teste usada pelos scripts manuais desta pasta.
 *
 * Vêm só de variáveis de ambiente (TEST_USER_EMAIL e TEST_USER_PASSWORD, veja .env.example)
 * para que nenhum e-mail ou senha real fique versionado. Chame depois do dotenv.config(),
 * porque a leitura acontece na hora da chamada.
 */
export function requireTestCredentials(): { email: string; password: string } {
  const email = process.env.TEST_USER_EMAIL
  const password = process.env.TEST_USER_PASSWORD

  if (!email || !password) {
    console.error('Defina TEST_USER_EMAIL e TEST_USER_PASSWORD no .env.local (veja .env.example).')
    process.exit(1)
  }

  return { email, password }
}
