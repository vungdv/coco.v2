// Start: remember an email link before Supabase clears the hash, load the config, pick the backend.
import './styles.css'
import { openedFromEmailLink } from './auth/session.ts'
import { createBackend } from './shared/backend/index.ts'
import { loadConfig, voiceOn } from './shared/config.ts'
import { speechCtor } from './shared/speech.ts'
import type { BpbApp } from './app-shell/ui/bpb-app.ts'
import './app-shell/ui/bpb-app.ts'

const fromEmailLink = openedFromEmailLink()
const config = loadConfig()
const backend = await createBackend(config)
document.querySelector<BpbApp>('bpb-app')?.start({ backend, fromEmailLink, voice: voiceOn(config, !!speechCtor()) })
