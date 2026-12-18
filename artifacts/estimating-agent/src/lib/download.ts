/**
 * File downloads go through one helper so the hosted build can hand them to
 * the browser (anchor click) while the Claude artifact build routes them
 * through the platform's `downloads` capability, which is the only way a
 * sandboxed artifact page may save a file.
 */
export type DownloadHandler = (url: string, fallbackFilename: string) => Promise<void>;

let handler: DownloadHandler | null = null;

export function setDownloadHandler(next: DownloadHandler | null): void {
  handler = next;
}

export async function downloadFromApi(url: string, fallbackFilename: string): Promise<void> {
  if (handler) {
    await handler(url, fallbackFilename);
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = fallbackFilename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
