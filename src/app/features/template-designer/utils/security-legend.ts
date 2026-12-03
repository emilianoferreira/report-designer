/** The format permits abbreviations without enumerating them. Recognize only unambiguous wording. */
export function isSecurityLegend(text: string): boolean {
  return /^c[oó]d(?:igo|\.)?\s+(?:de\s+)?seg(?:uridad|\.)?\s*:?$/iu.test(text.normalize('NFC').trim());
}

/** Some molds print both parts as one field, separated by a space or colon. */
export function labelledSecurityCode(text: string): string | undefined {
  const parts = /^(.*?)(?:\s*:\s*|\s+)(\S{6})$/u.exec(text.trim());
  return parts && isSecurityLegend(parts[1]) ? parts[2] : undefined;
}

/** A standalone caption between the symbol and the end of the code line may be an unfamiliar abbreviation. */
export function sealCaptionCandidates(footer: Element, qr: Element, code: Element): HTMLElement[] {
  const symbol = qr.getBoundingClientRect(), hash = code.getBoundingClientRect();
  const left = Math.min(symbol.left, hash.left), right = Math.max(symbol.right, hash.right);
  return Array.from(footer.querySelectorAll<HTMLElement>('.element-text,.element-datafield,.element-formula')).filter(node => {
    if (node === code || !node.textContent?.trim()) return false;
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.top >= symbol.bottom - 0.05 &&
      box.left < right && box.right > left &&
      (isSecurityLegend(node.textContent) || box.top < hash.bottom - 0.05);
  });
}
