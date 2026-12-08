import { expect, type APIRequestContext } from '@playwright/test'
import { env } from './env'

interface MailpitSearch {
  messages: { ID: string; Subject: string }[]
}

/**
 * Waits for an e-mail to `to` in the Mailpit dev inbox and returns the first link in it that
 * starts with `pathPrefix` (for example /verify-email).
 */
export async function linkFromEmail(request: APIRequestContext, to: string, pathPrefix: string): Promise<URL> {
  let messageId = ''
  await expect
    .poll(
      async () => {
        const response = await request.get(`${env.mailpitUrl}/api/v1/search`, { params: { query: `to:"${to}"` } })
        if (!response.ok()) return ''
        const body = (await response.json()) as MailpitSearch
        messageId = body.messages[0]?.ID ?? ''
        return messageId
      },
      { message: `an e-mail to ${to} in Mailpit (${env.mailpitUrl})`, timeout: 20_000 },
    )
    .not.toBe('')

  const message = await request.get(`${env.mailpitUrl}/api/v1/message/${messageId}`)
  expect(message.ok()).toBeTruthy()
  const { Text } = (await message.json()) as { Text: string }
  const link = (Text.match(/https?:\/\/\S+/g) ?? []).map((raw) => new URL(raw)).find((url) => url.pathname.startsWith(pathPrefix))
  expect(link, `a ${pathPrefix} link in the e-mail`).toBeDefined()
  return link!
}
