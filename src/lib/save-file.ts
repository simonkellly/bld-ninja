import { isNative } from './platform';

/** Hands a text file to the user: the share sheet in the iOS app, a download in the browser. */
export async function saveTextFile(name: string, text: string, type: string) {
  const file = new File([text], name, { type });
  if (isNative && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
