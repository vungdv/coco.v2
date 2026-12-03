// Start: remember an email link before Supabase clears the hash, load the config, pick the backend.
import { openedFromEmailLink } from './auth/session.js'
import { createBackend } from './shared/backend/index.js'
import { loadConfig } from './shared/config.js'
import './app-shell/ui/bpb-app.js'

const fromEmailLink = openedFromEmailLink()
const backend = await createBackend(await loadConfig())
const app = /** @type {import('./app-shell/ui/bpb-app.js').BpbApp} */ (document.querySelector('bpb-app'))
app.start({ backend, fromEmailLink })
