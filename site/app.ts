import { type Converter, converters } from "./converters.ts";

async function copy(value: string, button: HTMLButtonElement): Promise<void> {
  const status = document.getElementById("copy-status")!;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = "Copied";
    status.textContent = "Value copied to clipboard.";
  } catch {
    status.textContent = "Clipboard unavailable. Select the value and copy it manually.";
    button.textContent = "Select text";
    const field = button.closest(".field")?.querySelector("textarea");
    field?.focus();
    field?.select();
  }
  window.setTimeout(() => {
    button.textContent = "Copy";
  }, 1800);
}

function connectConverter(converter: Converter): void {
  const section = document.getElementById(converter.id)!;
  const example = section.querySelector<HTMLButtonElement>(".example-button")!;
  const message = section.querySelector<HTMLParagraphElement>(".conversion-status")!;
  const field = (side: "source" | "encoded") => ({
    input: section.querySelector<HTMLTextAreaElement>(`#${converter.id}-${side}`)!,
    copyButton: section.querySelector<HTMLButtonElement>(`.field-${side} .copy-button`)!,
  });
  const source = field("source");
  const encoded = field("encoded");
  for (const { input, copyButton } of [source, encoded]) {
    copyButton.addEventListener("click", () => void copy(input.value, copyButton));
  }
  example.disabled = false;

  function update(side: "source" | "encoded") {
    const origin = side === "source" ? source : encoded;
    const target = side === "source" ? encoded : source;
    source.input.removeAttribute("aria-invalid");
    encoded.input.removeAttribute("aria-invalid");
    message.classList.remove("is-error");
    const value = origin.input.value.trim();
    try {
      if (!value) {
        target.input.value = "";
        message.textContent = "Enter a value on either side to get started.";
      } else {
        target.input.value = side === "source" ? converter.encode(value) : converter.decode(value);
        message.textContent = `${source.input.value.trim().length} → ${encoded.input.value.trim().length} characters. ${side === "source" ? "Encoded" : "Decoded"} successfully.`;
      }
    } catch (error) {
      target.input.value = "";
      origin.input.setAttribute("aria-invalid", "true");
      message.classList.add("is-error");
      message.textContent =
        error instanceof Error ? error.message : "Unable to convert this value.";
    }
    source.copyButton.disabled =
      !source.input.value.trim() || source.input.hasAttribute("aria-invalid");
    encoded.copyButton.disabled =
      !encoded.input.value.trim() || encoded.input.hasAttribute("aria-invalid");
  }

  source.input.addEventListener("input", () => update("source"));
  encoded.input.addEventListener("input", () => update("encoded"));
  example.addEventListener("click", () => {
    source.input.value = converter.example;
    update("source");
  });
  update("source");
}

converters.forEach(connectConverter);
