export interface NeteaseCliConfig {
  cwd: string;
  appId?: string;
  privateKey?: string;
  homeDir?: string;
}

type CliEnv = Record<string, string | undefined>;

interface ExecFileOptions {
  cwd: string;
  env: CliEnv;
}

interface ExecFileResult {
  stdout: string;
  stderr: string;
}

type ExecFileLike = (
  file: string,
  args: string[],
  options: ExecFileOptions
) => Promise<ExecFileResult>;

type MissingCredential = 'NETEASE_APP_ID' | 'NETEASE_PRIVATE_KEY';

const CLI_PACKAGE = '@music163/ncm-cli';

export function resolveNeteaseCliHome(cwd: string, explicitHome?: string): string {
  return explicitHome ?? `${cwd}\\.lyra\\netease-cli`;
}

export function parseNeteaseCliOutput(stdout: string): unknown {
  const trimmed = stdout.trim();

  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    return lines.at(-1) ?? trimmed;
  }
}

export function createNeteaseCliClient(execFile: ExecFileLike) {
  return {
    async checkLogin(config: NeteaseCliConfig) {
      const missing = getMissingCredentials(config);

      if (canConfigureInline(config) && missing.length === 0) {
        await ensureConfigured(execFile, config);
      }

      try {
        const payload = await runCli(execFile, config, ['login', '--check', '--output', 'json']);

        return {
          configured: true as const,
          loggedIn: isLoggedInPayload(payload),
          payload
        };
      } catch (error) {
        if (isMissingApiKeyError(error)) {
          return {
            configured: false as const,
            loggedIn: false as const,
            missing
          };
        }

        throw error;
      }
    },

    async searchSongs(keyword: string, config: NeteaseCliConfig) {
      const missing = getMissingCredentials(config);

      if (canConfigureInline(config) && missing.length === 0) {
        await ensureConfigured(execFile, config);
      }

      try {
        const payload = await runCli(execFile, config, [
          'search',
          'song',
          '--keyword',
          keyword,
          '--output',
          'json'
        ]);

        return {
          configured: true as const,
          keyword,
          payload
        };
      } catch (error) {
        if (isMissingApiKeyError(error)) {
          return {
            configured: false as const,
            keyword,
            missing
          };
        }

        throw error;
      }
    },

    async getDailyRecommendations(config: NeteaseCliConfig) {
      const missing = getMissingCredentials(config);

      if (canConfigureInline(config) && missing.length === 0) {
        await ensureConfigured(execFile, config);
      }

      try {
        const payload = await runCli(execFile, config, ['recommend', 'daily', '--output', 'json']);

        return {
          configured: true as const,
          payload
        };
      } catch (error) {
        if (isMissingApiKeyError(error)) {
          return {
            configured: false as const,
            missing
          };
        }

        throw error;
      }
    }
  };
}

function getMissingCredentials(config: NeteaseCliConfig): MissingCredential[] {
  const missing: MissingCredential[] = [];

  if (!config.appId?.trim()) {
    missing.push('NETEASE_APP_ID');
  }

  if (!config.privateKey?.trim()) {
    missing.push('NETEASE_PRIVATE_KEY');
  }

  return missing;
}

async function ensureConfigured(execFile: ExecFileLike, config: NeteaseCliConfig) {
  const normalizedPrivateKey = normalizePrivateKey(config.privateKey!);

  await runCli(execFile, config, ['config', 'set', 'appId', config.appId!.trim()]);
  await runCli(execFile, config, ['config', 'set', 'privateKey', normalizedPrivateKey]);
}

async function runCli(execFile: ExecFileLike, config: NeteaseCliConfig, cliArgs: string[]) {
  const { file, args } = getCliInvocation(cliArgs);
  const { stdout } = await execFile(file, args, {
    cwd: config.cwd,
    env: buildCliEnv(config)
  });

  return parseNeteaseCliOutput(stdout);
}

function buildCliEnv(config: NeteaseCliConfig): CliEnv {
  const cliHome = resolveNeteaseCliHome(config.cwd, config.homeDir);
  const processRef = globalThis as typeof globalThis & {
    process?: {
      env?: CliEnv;
      platform?: string;
    };
  };
  const processEnv = processRef.process?.env;

  return {
    ...processEnv,
    HOME: cliHome,
    USERPROFILE: cliHome
  };
}

function getCliInvocation(cliArgs: string[]) {
  const processRef = globalThis as typeof globalThis & {
    process?: {
      platform?: string;
    };
  };

  if (processRef.process?.platform === 'win32') {
    return {
      file: 'cmd.exe',
      args: ['/c', 'npx.cmd', CLI_PACKAGE, ...cliArgs]
    };
  }

  return {
    file: 'npx',
    args: [CLI_PACKAGE, ...cliArgs]
  };
}

function isLoggedInPayload(payload: unknown): boolean {
  if (typeof payload === 'string') {
    return payload.includes('已登录') || payload.toLowerCase().includes('logged');
  }

  if (payload && typeof payload === 'object') {
    const candidate = payload as {
      loggedIn?: boolean;
      success?: boolean;
      code?: number;
      data?: {
        loggedIn?: boolean;
      };
    };

    if (typeof candidate.loggedIn === 'boolean') {
      return candidate.loggedIn;
    }

    if (typeof candidate.data?.loggedIn === 'boolean') {
      return candidate.data.loggedIn;
    }

    if (candidate.success === true) {
      return true;
    }
  }

  return false;
}

function canConfigureInline(config: NeteaseCliConfig): boolean {
  return getPlatform() !== 'win32' && getMissingCredentials(config).length === 0;
}

function isMissingApiKeyError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return /API key 未设置|api key/i.test(error.message);
}

function getPlatform() {
  const processRef = globalThis as typeof globalThis & {
    process?: {
      platform?: string;
    };
  };

  return processRef.process?.platform;
}

function normalizePrivateKey(value: string): string {
  return value
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n');
}
