/** Reads a CSV file with a header line. Values hold no comma. */
export async function readCsv(file: File): Promise<Record<string, string>[]> {
  const [header, ...lines] = (await file.text()).trim().split(/\r?\n/);
  const names = header.split(",").map((name) => name.trim());
  return lines.map((line) => {
    const values = line.split(",");
    return Object.fromEntries(names.map((name, i) => [name, (values[i] ?? "").trim()]));
  });
}
