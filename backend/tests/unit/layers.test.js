import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// The MVC rules of the backend (Lab 7, SDD 6.1), checked on the source files:
// routes -> controller -> service -> repository -> Prisma. A file that breaks
// a rule makes this test fail and names the file.
const SRC = join(import.meta.dirname, '../../src');

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return files(join(dir, entry.name));
    return entry.name.endsWith('.js') ? [join(dir, entry.name)] : [];
  });

// Every file with the paths it imports, e.g. 'modules/auth/auth.service.js'
// with ['bcryptjs', './auth.repository.js', ...].
const sources = files(SRC).map((path) => ({
  name: relative(SRC, path).replaceAll('\\', '/'),
  imports: [...readFileSync(path, 'utf8').matchAll(/from '([^']+)'/g)].map(
    (match) => match[1],
  ),
}));

const importing = (pattern) =>
  sources
    .filter((source) => source.imports.some((path) => pattern.test(path)))
    .map((source) => source.name);

describe('backend layers (MVC)', () => {
  it('finds the source files', () => {
    expect(sources.length).toBeGreaterThan(50);
  });

  it('only the repositories (and src/config) use the Prisma client', () => {
    const offenders = importing(/config\/db\.js$|^@prisma\/client$/).filter(
      (name) => !name.endsWith('.repository.js') && !name.startsWith('config/'),
    );
    expect(offenders).toEqual([]);
  });

  it('controllers never call a repository directly', () => {
    const offenders = importing(/repository\.js$/).filter((name) =>
      name.endsWith('.controller.js'),
    );
    expect(offenders).toEqual([]);
  });

  it('route files only map endpoints to controllers', () => {
    const offenders = importing(/(service|repository)\.js$/).filter((name) =>
      name.endsWith('.routes.js'),
    );
    expect(offenders).toEqual([]);
  });
});
