/**
 * Browsers only offer the clipboard on https and localhost, while many servers
 * at home are opened over http.
 */
export async function copyText(text: string) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.append(textArea);
  textArea.select();
  const isCopied = document.execCommand('copy');
  textArea.remove();
  if (!isCopied) {
    throw new Error('Copying is not possible');
  }
}
