// Start: remember an email link before Supabase clears the hash, load the config, connect to Supabase.
import { openedFromEmailLink } from './auth/session.js'
import { createBackend } from './shared/backend/index.js'
import { hasBackend, loadConfig, voiceOn } from './shared/config.js'
import { speechCtor } from './shared/speech.js'
import './app-shell/ui/bpb-app.js'

const fromEmailLink = openedFromEmailLink()
const config = await loadConfig()
const app = /** @type {import('./app-shell/ui/bpb-app.js').BpbApp} */ (document.querySelector('bpb-app'))
if (hasBackend(config)) app.start({ backend: await createBackend(config), fromEmailLink, voice: voiceOn(config, !!speechCtor()) })
else app.showNotConfigured()
