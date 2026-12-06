type StorageEntry = {
  name: string;
  id: string | null;
};

type StorageFolderBucket = {
  list: (
    folder: string,
    options: { limit: number; offset: number },
  ) => PromiseLike<{ data: StorageEntry[] | null; error: unknown }>;
  remove: (paths: string[]) => PromiseLike<{ error: unknown }>;
};

const STORAGE_PAGE_SIZE = 1000;

export const emptyStorageFolder = async (
  bucket: StorageFolderBucket,
  folder: string,
): Promise<void> => {
  await removeFolderContents(bucket, folder);
};

// Storage list results compact after every removal. Always read page zero:
// advancing an offset after deleting page one skips what used to be page two.
// Sub-folders come back as entries with a null id, removing their path deletes
// nothing, so their files are emptied first. A full page that removed nothing
// stops the loop, otherwise it would read the same page forever.
const removeFolderContents = async (
  bucket: StorageFolderBucket,
  folder: string,
): Promise<number> => {
  const { data: entries, error: listError } = await bucket.list(folder, {
    limit: STORAGE_PAGE_SIZE,
    offset: 0,
  });
  if (null !== listError) {
    throw listError;
  }

  if (null === entries || 0 === entries.length) {
    return 0;
  } else {
    const removedFromPage = await removePage(bucket, folder, entries);

    if (entries.length < STORAGE_PAGE_SIZE || 0 === removedFromPage) {
      return removedFromPage;
    } else {
      return removedFromPage + (await removeFolderContents(bucket, folder));
    }
  }
};

const removePage = async (
  bucket: StorageFolderBucket,
  folder: string,
  entries: StorageEntry[],
): Promise<number> => {
  const nestedCounts = await Promise.all(
    entries
      .filter((entry) => null === entry.id)
      .map((entry) => removeFolderContents(bucket, `${folder}/${entry.name}`)),
  );
  const nestedTotal = nestedCounts.reduce((sum, count) => sum + count, 0);

  const paths = entries
    .filter((entry) => null !== entry.id)
    .map((entry) => `${folder}/${entry.name}`);
  if (0 < paths.length) {
    const { error: removeError } = await bucket.remove(paths);
    if (null !== removeError) {
      throw removeError;
    }
  }

  return nestedTotal + paths.length;
};
