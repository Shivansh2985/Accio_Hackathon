// Local validation only. No network, deployment or secret output.
import { parse } from 'dotenv'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { X509Certificate } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import * as webpush from 'web-push'

export function releaseInputs(settings, readCA = readFileSync) {
  const errors = []
  const check = (key, fn) => {
    try {
      if (!fn()) errors.push(key)
    } catch {
      errors.push(key)
    }
  }
  let connection, ca
  check('CLOUD_DATABASE_URL', () => {
    const url = new URL(settings.CLOUD_DATABASE_URL)
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return false
    if (!url.hostname || !url.username || !url.password || url.pathname.length < 2) return false
    // Aiven appends sslmode=require. node-postgres would let this override the CA.
    url.searchParams.delete('sslmode')
    if (url.search || url.hash) return false
    connection = url.href
    return true
  })
  check('CLOUD_PG_CA_FILE', () => {
    const path = settings.CLOUD_PG_CA_FILE.replace(/^~[/]/, homedir() + '/')
    const certificate = new X509Certificate(readCA(path))
    ca = Buffer.from(certificate.toString()).toString('base64')
    return (
      certificate.ca &&
      Date.parse(certificate.validTo) > Date.now() &&
      Date.parse(certificate.validFrom) <= Date.now()
    )
  })
  check(
    'CLOUD_ADMIN_EMAIL',
    () => z.string().email().max(254).safeParse(settings.CLOUD_ADMIN_EMAIL).success,
  )
  check('HOSTLESS_PROJECT', () => settings.HOSTLESS_PROJECT.trim().length > 0)
  check('HOSTLESS_TOKEN', () => /^hlk_\S+$/.test(settings.HOSTLESS_TOKEN))
  check(
    'CLOUD_ADMIN_PASSWORD',
    () => settings.CLOUD_ADMIN_PASSWORD.length >= 16 && settings.CLOUD_ADMIN_PASSWORD.length <= 128,
  )
  check('CLOUD_JWT_SECRET', () => settings.CLOUD_JWT_SECRET.length >= 32)
  check('CLOUD_VAPID_*', () => {
    webpush.setVapidDetails(
      settings.CLOUD_VAPID_SUBJECT,
      settings.CLOUD_VAPID_PUBLIC_KEY,
      settings.CLOUD_VAPID_PRIVATE_KEY,
    )
    return true
  })
  check('CLOUD_ENABLE_GEMINI', () => ['true', 'false'].includes(settings.CLOUD_ENABLE_GEMINI))
  if (settings.CLOUD_ENABLE_GEMINI === 'true') check('GEMINI_API_KEY', () => !!settings.GEMINI_API_KEY)
  if (errors.length) return { errors }
  // Only this allowlist goes to the app. HOSTLESS_TOKEN is a local control-plane credential.
  const runtime = {
    DATABASE_URL: connection,
    PG_CA_BASE64: ca,
    ADMIN_EMAIL: settings.CLOUD_ADMIN_EMAIL,
    ADMIN_PASSWORD: settings.CLOUD_ADMIN_PASSWORD,
    JWT_SECRET: settings.CLOUD_JWT_SECRET,
    VAPID_PUBLIC_KEY: settings.CLOUD_VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: settings.CLOUD_VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: settings.CLOUD_VAPID_SUBJECT,
    SIM_INTERVAL_MS: '2500',
    GEMINI_DEMO: 'false',
    ...(settings.CLOUD_ENABLE_GEMINI === 'true' ? { GEMINI_API_KEY: settings.GEMINI_API_KEY } : {}),
  }
  return { errors, runtime }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { errors } = releaseInputs(parse(readFileSync('.env')))
    if (errors.length) {
      console.log('Missing or invalid fields', errors.join(', '))
      process.exitCode = 1
    } else console.log('Local input checks passed. Provider access and deployment are still unverified.')
  } catch {
    console.error('Cannot read the private .env file.')
    process.exitCode = 1
  }
}
