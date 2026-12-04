// Start: remember an email link before Supabase clears the hash, load the config, connect to Supabase.
import './styles.css'
import { openedFromEmailLink } from './auth/session.ts'
import { createBackend } from './shared/backend/index.ts'
import { hasBackend, loadConfig, voiceOn } from './shared/config.ts'
import { speechCtor } from './shared/speech.ts'
import type { BpbApp } from './app-shell/ui/bpb-app.ts'
import './app-shell/ui/bpb-app.ts'

const fromEmailLink = openedFromEmailLink()
const config = loadConfig()
const app = document.querySelector<BpbApp>('bpb-app')
if (hasBackend(config)) app?.start({ backend: await createBackend(config), fromEmailLink, voice: voiceOn(config, !!speechCtor()) })
else app?.showNotConfigured()
