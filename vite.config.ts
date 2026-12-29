import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build, defineConfig, type Plugin } from 'vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

function gitSha(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
}

/**
 * `import code from './x.ts?framed'` gives a whole program as the text of one script, for a frame
 * that has no address and so cannot load any file.
 */
function framed(): Plugin {
  const SUFFIX = '?framed';
  return {
    name: 'framed',
    enforce: 'pre',
    async load(id) {
      if (!id.endsWith(SUFFIX)) return null;
      const entry = id.slice(0, -SUFFIX.length);
      const built = await build({
        configFile: false,
        logLevel: 'warn',
        build: {
          write: false,
          target: 'es2022',
          lib: { entry, formats: ['iife'], name: 'framed' },
        },
      });
      const [output] = [built].flat();
      if (!output || !('output' in output)) throw new Error(`${entry} gave nothing`);
      const [{ code, moduleIds }] = output.output;
      for (const file of moduleIds) this.addWatchFile(file.split('?')[0] ?? file);
      return `export default ${JSON.stringify(code.replaceAll('</script', '<\\/script'))}`;
    },
  };
}

/**
 * Writes into the page which files the game consists of, so that the title can send for them while
 * nobody has chosen anything yet. See src/ui/game-files.ts.
 */
function gameFiles(): Plugin {
  return {
    name: 'game-files',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_, { bundle = {} }) {
        const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
        const files = new Set<string>();
        const add = (name: string) => {
          const chunk = chunks.find(({ fileName }) => fileName === name);
          if (!chunk || files.has(name)) return;
          files.add(name);
          for (const css of chunk.viteMetadata?.importedCss ?? []) files.add(css);
          chunk.imports.forEach(add);
        };
        const game = chunks.find((chunk) => chunk.facadeModuleId?.endsWith('/src/main.ts'));
        if (!game) throw new Error('The game is in none of the files');
        add(game.fileName);
        // These come with every start, too, and the rest only in special cases.
        for (const name of game.dynamicImports) if (!/debug|lookdev/.test(name)) add(name);
        return [
          {
            tag: 'script',
            attrs: { id: 'game-files', type: 'application/json' },
            children: JSON.stringify([...files].map((file) => `/${file}`)),
            injectTo: 'body',
          },
        ];
      },
    },
  };
}

/**
 * Lists everything the game can ever ask for, for the copy that plays without a connection. See
 * src/ui/offline.ts.
 */
function offlineFiles(): Plugin {
  let out = '';
  return {
    name: 'offline-files',
    apply: 'build',
    configResolved(config) {
      out = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(out.length).replaceAll('\\', '/'))
        // The worker keeps itself, and the others are never asked for in play.
        .filter(
          (path) =>
            !/\.map$|^\/(sw\.js|staticwebapp\.config\.json|offline-files\.json)$/.test(path),
        )
        .sort()
        .map((path) => {
          const bytes = readFileSync(join(out, path));
          const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
          return [path, [hash, bytes.length]] as const;
        });
      writeFileSync(join(out, 'offline-files.json'), JSON.stringify(Object.fromEntries(files)));
    },
  };
}

export default defineConfig({
  plugins: [framed(), gameFiles(), offlineFiles()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(gitSha()),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    chunkSizeWarningLimit: 2048,
  },
  worker: {
    format: 'es',
  },
});
