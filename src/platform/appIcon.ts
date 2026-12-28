import { Capacitor } from '@capacitor/core'
import { AppIcon } from '@capacitor-community/app-icon'
import type { CoachId } from '../config/coaches'

const url = (path: string) => `${import.meta.env.BASE_URL}${path}`
/** Matches the icon to the coach: browser tab, saved web app, and the home screen in the store apps. */
export async function applyAppIcon(coach: CoachId): Promise<void> {
  const set = (rel: string, href: string) => document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)?.setAttribute('href', url(href))
  set('icon', `icons/${coach}-48.png`)
  set('apple-touch-icon', `icons/${coach}-180.png`)
  set('manifest', `manifest-${coach}.webmanifest`)
  if (!Capacitor.isNativePlatform()) return
  try {
    const all = ['owl', 'otter'] // Magoo is the primary icon, so he is a reset rather than an alternate.
    if (coach === 'magoo') await AppIcon.reset({ suppressNotification: true, disable: all })
    else await AppIcon.change({ name: coach, suppressNotification: true, disable: all.filter((c) => c !== coach) })
  } catch (error) {
    console.warn('App icon could not be changed', error)
  }
}
