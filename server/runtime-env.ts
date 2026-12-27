// Deployment credentials share the private file but must stay out of the app and its worker.
import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'dotenv'

if (existsSync('.env')) {
  const settings = parse(readFileSync('.env'))
  for (const [key, value] of Object.entries(settings)) {
    if (!/^(CLOUD_|HOSTLESS_)/.test(key) && process.env[key] === undefined) process.env[key] = value
  }
}
