import { useState } from 'react'
import {
  credentialById,
  readCredential,
  syncFeatureFlagsCredentials,
  writeCredential,
  type CredentialDefinition,
  type CredentialWrite,
} from './credentials.ts'

export function SettingsDialog({ credentialIds, onClose }: { credentialIds: readonly string[]; onClose: () => void }) {
  const entries = credentialIds
    .map((id) => credentialById(id))
    .filter((entry): entry is CredentialDefinition => entry !== undefined)
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(entries.map((entry) => [entry.id, readCredential(entry.id) ?? ''])),
  )
  const [note, setNote] = useState<CredentialWrite | null>(null)

  const save = () => {
    let failed = false
    const next: Record<string, string> = { ...values }
    for (const entry of entries) {
      const written = writeCredential(entry.id, values[entry.id] ?? '')
      if (written === 'unavailable') failed = true
      else next[entry.id] = readCredential(entry.id) ?? ''
    }
    setValues(next)
    syncFeatureFlagsCredentials()
    setNote(failed ? 'unavailable' : 'saved')
  }

  return (
    <div className="host-dialog" role="presentation" onClick={onClose}>
      <div
        className="host-dialog__panel"
        role="dialog"
        aria-labelledby="host-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="host-dialog__head">
          <h2 id="host-settings-title">Settings</h2>
          <button type="button" className="host-dialog__close" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="host-dialog__warning">
          Keys stay in localStorage on this browser. Any script that runs on this page can read them. There is no
          backend.
        </p>
        {sections(entries).map((section) => (
          <section key={section.title ?? section.entries[0]?.id} className="host-field">
            {section.title ? (
              <div className="host-field__heading">
                <p className="host-field__label">{section.title}</p>
                <a href={section.entries[0]?.createUrl} target="_blank" rel="noopener noreferrer">
                  Create key
                </a>
              </div>
            ) : null}
            {section.title ? <p className="host-field__sent">Sent to: {section.entries[0]?.sentTo}</p> : null}
            {section.entries.map((entry) => (
              <label key={entry.id} className="host-field__control">
                <span className="host-field__heading">
                  <span className="host-field__label">{entry.label}</span>
                  {section.title ? null : (
                    <a href={entry.createUrl} target="_blank" rel="noopener noreferrer">
                      Create key
                    </a>
                  )}
                </span>
                {section.title ? null : <span className="host-field__sent">Sent to: {entry.sentTo}</span>}
                <input
                  type="password"
                  name={`${entry.id}-api-key`}
                  autoComplete="off"
                  spellCheck={false}
                  value={values[entry.id] ?? ''}
                  onChange={(event) => {
                    setValues((current) => ({ ...current, [entry.id]: event.target.value }))
                    setNote(null)
                  }}
                />
              </label>
            ))}
          </section>
        ))}
        <div className="host-dialog__save">
          <button type="button" onClick={save}>
            Save
          </button>
        </div>
        {note === 'saved' ? <p className="host-field__note">Saved.</p> : null}
        {note === 'unavailable' ? (
          <p className="host-field__note">The keys could not be saved in this browser.</p>
        ) : null}
      </div>
    </div>
  )
}

function sections(entries: readonly CredentialDefinition[]): { title?: string; entries: CredentialDefinition[] }[] {
  const result: { title?: string; entries: CredentialDefinition[] }[] = []
  for (const entry of entries) {
    const current = entry.group === undefined ? undefined : result.find((section) => section.title === entry.group)
    if (current === undefined) result.push({ title: entry.group, entries: [entry] })
    else current.entries.push(entry)
  }
  return result
}
