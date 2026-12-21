import './voyantraHero.css'
import hero from './images/home/hero-kerala.webp'
import beaches from './images/home/beaches.svg'
import mountains from './images/home/mountains.svg'
import heritage from './images/home/heritage.svg'
import honeymoon from './images/home/honeymoon.svg'
import wildlife from './images/home/wildlife.svg'
import adventure from './images/home/adventure.svg'
import ladakh from './images/packages/ladakh.webp'
import bali from './images/packages/bali.webp'
import jaipur from './images/packages/jaipur.webp'
import kashmir from './images/destinations/kashmir.webp'
import goa from './images/destinations/goa.webp'
import dubai from './images/destinations/dubai.webp'
import switzerland from './images/destinations/switzerland.webp'
import maldives from './images/destinations/maldives.webp'

export const images = {hero, beaches, mountains, heritage, honeymoon, wildlife, adventure,
  ladakh, bali, jaipur, kashmir, goa, dubai, switzerland, maldives,
  logo: '/logo.png', favicon: '/favicon.png'}
export function localImage(value) {
  const name = String(value ?? '').trim().toLowerCase().replace(/[-_]+/g,' ')
  const key = Object.keys(images).find(k => name === k || name.startsWith(k+' '))
  return key ? images[key] : undefined
}
export const heroStyle = {backgroundImage:
  'linear-gradient(90deg,rgba(0,22,20,.61),rgba(0,22,20,.08) 52%,rgba(0,22,20,.12)),url("'+hero+'")',
  backgroundSize:'cover',backgroundRepeat:'no-repeat',backgroundPosition:'center center'}
