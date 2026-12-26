const MAX_FILE_BYTES = 1024 * 1024;

export interface CypherFilePicker {
  onOpen: () => void;
  disabled: boolean;
  error: string | null;
}

export async function readCypherFile(file: File): Promise<string> {
  if (!/\.cypher$/i.test(file.name)) throw new Error('Choose a .cypher file.');
  if (file.size > MAX_FILE_BYTES) throw new Error('Choose a .cypher file no larger than 1 MiB.');

  const bytes = await file.arrayBuffer().catch(() => {
    throw new Error('Could not read the file. Choose it again to retry.');
  });
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Choose a .cypher file saved as UTF-8 text.');
  }
  if (text.includes('\0')) throw new Error('Choose a .cypher file saved as UTF-8 text.');
  if (!text.trim()) throw new Error('The .cypher file is empty.');
  return text;
}
