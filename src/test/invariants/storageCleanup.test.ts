import { describe, expect, it, vi } from 'vitest';
import { emptyStorageFolder } from '../../../supabase/functions/_shared/storageCleanup.ts';

const FOLDER = 'user-1';

// A flat set of object paths. Listing a folder returns its files with an id
// and its sub-folders with a null id, like Storage does.
const makeTree = (paths: string[]) => {
  const objects = new Set(paths);
  const list = vi.fn(
    async (folder: string, options: { limit: number; offset: number }) => {
      const prefix = `${folder}/`;
      const children = [...objects]
        .filter((path) => path.startsWith(prefix))
        .map((path) => path.slice(prefix.length));
      const names = [...new Set(children.map((child) => child.split('/')[0]))];
      const entries = names.map((name) => ({
        name,
        id: fileIdOrNull(children, name),
      }));

      return {
        data: entries.slice(options.offset, options.offset + options.limit),
        error: null,
      };
    },
  );
  const remove = vi.fn(async (removed: string[]) => {
    removed.forEach((path) => objects.delete(path));

    return { error: null };
  });

  return {
    bucket: { list, remove },
    list,
    remove,
    remaining: () => [...objects],
  };
};

const fileIdOrNull = (children: string[], name: string) => {
  if (children.includes(name)) {
    return name;
  } else {
    return null;
  }
};

const makeBucket = (count: number) =>
  makeTree(
    Array.from({ length: count }, (_, index) => `${FOLDER}/receipt-${index}`),
  );

describe('Storage folder cleanup', () => {
  it('does not skip compacted pages after deleting more than 1,000 files', async () => {
    const { bucket, list, remove, remaining } = makeBucket(1501);

    await emptyStorageFolder(bucket, FOLDER);

    expect(remaining()).toEqual([]);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(list.mock.calls.map((call) => call[1].offset)).toEqual([0, 0]);
  });

  it('removes files inside a sub-folder by their full path', async () => {
    const { bucket, remove, remaining } = makeTree([
      `${FOLDER}/receipt-0`,
      `${FOLDER}/a/receipt-1`,
      `${FOLDER}/a/b/receipt-2`,
    ]);

    await emptyStorageFolder(bucket, FOLDER);

    const removedPaths = remove.mock.calls.flat(2);
    expect(remaining()).toEqual([]);
    expect(removedPaths).toEqual(
      expect.arrayContaining([
        `${FOLDER}/receipt-0`,
        `${FOLDER}/a/receipt-1`,
        `${FOLDER}/a/b/receipt-2`,
      ]),
    );
    expect(removedPaths).not.toContain(`${FOLDER}/a`);
  });

  it('terminates on a full page of folders that hold nothing removable', async () => {
    const folders = Array.from({ length: 1000 }, (_, index) => ({
      name: `empty-${index}`,
      id: null,
    }));
    const pages: Record<string, typeof folders> = { [FOLDER]: folders };
    const list = vi.fn(async (folder: string) => ({
      data: pages[folder] ?? [],
      error: null,
    }));
    const bucket = { list, remove: vi.fn() };

    await emptyStorageFolder(bucket, FOLDER);

    expect(bucket.remove).not.toHaveBeenCalled();
    expect(list.mock.calls.filter((call) => FOLDER === call[0])).toHaveLength(
      1,
    );
  });

  it('stops before deletion when listing fails', async () => {
    const listError = new Error('list failed');
    const bucket = {
      list: vi.fn().mockResolvedValue({ data: null, error: listError }),
      remove: vi.fn(),
    };

    await expect(emptyStorageFolder(bucket, FOLDER)).rejects.toBe(listError);
    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it('surfaces removal failures so account deletion can be retried', async () => {
    const removeError = new Error('remove failed');
    const bucket = {
      list: vi.fn().mockResolvedValue({
        data: [{ name: 'receipt.webp', id: 'receipt.webp' }],
        error: null,
      }),
      remove: vi.fn().mockResolvedValue({ error: removeError }),
    };

    await expect(emptyStorageFolder(bucket, FOLDER)).rejects.toBe(removeError);
  });
});
