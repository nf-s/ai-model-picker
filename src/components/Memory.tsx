import type { CoreLocal, LocalModel } from '../lib/core-schema';
import {
  defaultMemory,
  memoryChoices,
  memoryFrom,
  memorySourceText,
  memoryText,
  parametersSourceText,
  parametersText,
  tierLabel,
} from '../lib/local';
import type { Memory } from '../lib/local';
import { outlookHref } from '../lib/route';
import './memory.css';

// The memory choice that Shortlist, Benchmarks, Profiles and Local outlook
// share: each option reads its GB and what machine has that much.
export function MemorySelect({
  local,
  value,
  onChange,
  any = false,
  label = 'Usable memory',
}: {
  local: CoreLocal;
  value: Memory | null;
  onChange: (memory: Memory | null) => void;
  // Offer "Any", which keeps every model.
  any?: boolean;
  label?: string;
}) {
  return (
    <select
      className="rd-select rd-memory"
      aria-label={label}
      value={value === null ? '' : String(value)}
      onChange={(event) => onChange(memoryFrom(event.target.value))}
    >
      {any && <option value="">Any</option>}
      {memoryChoices.map((gb) => {
        const tier = tierLabel(local, gb);
        return (
          <option key={gb} value={gb}>
            {tier ? `${gb} GB · ${tier}` : `${gb} GB`}
          </option>
        );
      })}
    </select>
  );
}

// A model's recorded memory figure and parameters, each linking to its
// source; the memory figure says how it was reached, with the calculation in
// its title.
export function LocalFigures({
  local,
  entry,
}: {
  local: CoreLocal;
  entry: LocalModel;
}) {
  return (
    <span className="rd-local">
      <a
        href={entry.memory.url}
        target="_blank"
        rel="noreferrer"
        title={memorySourceText(local, entry)}
      >
        {memoryText(entry)}
      </a>{' '}
      <span className="rd-local-basis">{entry.memory.basis}</span>
      {' · '}
      <a
        href={entry.parameters.url}
        target="_blank"
        rel="noreferrer"
        title={parametersSourceText(entry)}
      >
        {parametersText(entry)}
      </a>
    </span>
  );
}

// What On this machine means, under the control that chooses it.
export function LocalNote({
  local,
  memory,
  outlook,
}: {
  local: CoreLocal;
  memory: Memory | null;
  // Link to Local outlook with the same memory (Advanced only).
  outlook: boolean;
}) {
  return (
    <p className="rd-note rd-local-note">
      Only open models with a recorded size can match. Stated sizes can cover
      weights alone. Computed sizes assume {local.method.gbPerBillion} GB per
      billion parameters for {local.method.bits}-bit weights plus{' '}
      {Math.round((local.method.overhead - 1) * 100)}% for runtime and context.
      Long contexts can need more. Checked {local.checkedAt}.
      {outlook && (
        <>
          {' '}
          <a href={outlookHref(memory ?? defaultMemory)}>Local outlook</a>
        </>
      )}
    </p>
  );
}
