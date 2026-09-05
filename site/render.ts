import { type Converter, converters } from "./converters.ts";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function field(converter: Converter, side: "source" | "encoded", value: string): string {
  const id = `${converter.id}-${side}`;
  const label = side === "source" ? converter.sourceLabel : "oid64";
  const hint = side === "source" ? converter.sourceHint : converter.encodedHint;
  return `<div class="field field-${side}">
    <div class="field-heading">
      <label for="${id}">${escapeHtml(label)}</label>
      <button class="copy-button" type="button" aria-label="Copy ${escapeHtml(converter.title)} ${side} value" disabled>Copy</button>
    </div>
    <textarea id="${id}" rows="2" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-describedby="${id}-hint ${converter.id}-status" placeholder="${side === "source" ? "Enter a value to encode" : "Enter a value to decode"}">${escapeHtml(value)}</textarea>
    <p class="field-hint" id="${id}-hint">${escapeHtml(hint)}</p>
  </div>`;
}

export function renderConverters(): string {
  return converters
    .map((converter) => {
      const encoded = converter.encode(converter.example);
      return `<section class="converter" id="${converter.id}" aria-labelledby="${converter.id}-title">
      <div class="converter-header">
        <div>
          <h2 id="${converter.id}-title">${escapeHtml(converter.title)}</h2>
          <p class="description">${escapeHtml(converter.description)}</p>
        </div>
        <button class="example-button" type="button" aria-label="Use example: ${escapeHtml(converter.title)}" disabled>Use example</button>
      </div>
      <div class="fields">
        ${field(converter, "source", converter.example)}
        <span class="direction" aria-hidden="true">⇄</span>
        ${field(converter, "encoded", encoded)}
      </div>
      <p class="conversion-status" id="${converter.id}-status" role="status" aria-live="polite">${converter.example.length} → ${encoded.length} characters. Encoded successfully.</p>
    </section>`;
    })
    .join("\n");
}
