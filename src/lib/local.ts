import type { CoreLocal, LocalModel } from './core-schema.ts';

// "On this machine": the open-weight models whose 4-bit build is recorded as
// needing no more than a chosen amount of usable memory. The sizes come from
// core.json's `local` block, entered by hand from the linked sources.

// Usable model memory in GB; research/local-models.json labels each one.
export const memoryChoices: readonly [22, 48, 75, 100, 200, 400] = [
  22, 48, 75, 100, 200, 400,
];
export type Memory = (typeof memoryChoices)[number];
export const defaultMemory: Memory = 48;

// A choice from the address; anything else is ignored.
export const memoryFrom = (value: string | null): Memory | null =>
  memoryChoices.find((choice) => String(choice) === value) ?? null;

// A model fits when it has an entry, which always carries a memory figure,
// and that figure is no more than the choice. No entry never fits.
export const fits = (entry: LocalModel | null | undefined, gb: number) =>
  entry !== null && entry !== undefined && entry.memory.gb <= gb;

const number = (value: number, digits: number) =>
  value.toLocaleString('en-US', { maximumFractionDigits: digits });

// "19 GB".
export const memoryText = (entry: LocalModel) =>
  `${number(entry.memory.gb, 1)} GB`;

// "3.4B active of 26.4B"; a dense model "27B".
export function parametersText(entry: LocalModel) {
  const { activeB, totalB } = entry.parameters;
  return activeB === null
    ? `${number(totalB, 2)}B`
    : `${number(activeB, 2)}B active of ${number(totalB, 2)}B`;
}

// "26.4B × 0.606 GB × 1.10": a computed figure's calculation.
export function calculationText(local: CoreLocal, entry: LocalModel) {
  return `${number(entry.parameters.totalB, 2)}B × ${local.method.gbPerBillion} GB × ${local.method.overhead.toFixed(2)}`;
}

// Where the memory figure comes from, as the row's title text says it.
export function memorySourceText(local: CoreLocal, entry: LocalModel) {
  const { memory } = entry;
  const text =
    memory.basis === 'stated'
      ? 'Published size for a quantised build.'
      : `Computed: ${calculationText(local, entry)} = ${memoryText(entry)}. ${local.method.gbPerBillion} GB per billion parameters is a ${local.method.bits}-bit file; × ${local.method.overhead.toFixed(2)} covers context and runtime.`;
  return memory.note ? `${text} ${memory.note}` : text;
}

export function parametersSourceText(entry: LocalModel) {
  const { parameters } = entry;
  const text =
    parameters.basis === 'card'
      ? 'Parameters as the model card states them.'
      : "Parameters as the model's name states them.";
  return parameters.note ? `${text} ${parameters.note}` : text;
}

// "64 GB Mac at default settings, or two 24 GB cards".
export const tierLabel = (local: CoreLocal, gb: number) =>
  local.tiers.find((tier) => tier.gb === gb)?.label ?? '';
