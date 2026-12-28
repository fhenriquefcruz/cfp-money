export const SUPPORT_POLICY = Object.freeze({
  contactEmail:
    import.meta.env.VITE_SUPPORT_EMAIL ||
    import.meta.env.VITE_LEGAL_CONTACT_EMAIL ||
    'fhenriquefcruz@gmail.com',
  responseDeadline: 'até 5 dias corridos',
  responseTarget: 'até 2 dias úteis',
  timezone: 'America/Campo_Grande',
})
