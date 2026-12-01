export {}

declare global {
  interface Window {
    momentumDesktop?: {
      openWhatsApp(accountId: string, accountLabel: string): Promise<{ opened: boolean }>
      sendFileToAndroid?(): Promise<{ fileName?: string; canceled?: boolean }>
      removeWhatsAppAccount(accountId: string): Promise<void>
      setWhatsAppBounds?(bounds: { x: number; y: number; width: number; height: number } | null): void
    }
  }
}
